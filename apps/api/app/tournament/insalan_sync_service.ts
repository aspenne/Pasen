import type { Logger } from '@adonisjs/core/logger'
import { DateTime } from 'luxon'

import LanEntrant from '#models/lan_entrant'
import RiotAccount from '#models/riot_account'
import Setting from '#models/setting'
import { RiotApiError, RiotKeyRejectedError, RiotNotFoundError } from '#riot/errors'
import type { RiotClient } from '#riot/client'
import type { LeagueEntryDto } from '#riot/types'
import {
  INSALAN_TOURNAMENT,
  parseRoster,
  riotIdKey,
  type RawTournament,
  type Roster,
} from '#tournament/insalan_roster'

/** A French LAN: every entrant is looked up on EUW. */
const PLATFORM = 'euw1' as const

const FETCH_TIMEOUT_MS = 15_000

/** When insalan.fr was last asked for its list, whatever it answered. */
const ROSTER_ASKED_SETTING = 'insalan.roster_asked_at'

/** The hourly timer drifts: a pass this close to the due time is the due one. */
const ROSTER_SLACK_MS = 30 * 60_000

export type InsalanSyncReport = {
  teams: number
  players: number
  ranked: number
  unranked: number
  notFound: number
  invalid: number
  failed: number
  removed: number
  /** False when the stored players were used: the list was refused, or not due yet. */
  rosterRead: boolean
}

export type InsalanImportReport = {
  teams: number
  validated: number
  players: number
  added: number
  removed: number
}

/**
 * Reads INSALAN's team list and every listed player's Solo/Duo rank.
 *
 * The stored list is rewritten each time the organiser's is read, so a team that
 * drops out or swaps a player is followed. When insalan.fr refuses it, or was
 * asked less than `rosterEveryMs` ago, the players already stored still get
 * their rank: that comes from Riot, not from them.
 *
 * A Riot ID is resolved to a puuid once and kept; a player Pasen already tracks
 * reuses that account's puuid. Every Riot call is background priority, behind
 * the group's own polling.
 */
export class InsalanSyncService {
  readonly #fetch: typeof fetch

  constructor(
    private riot: Pick<RiotClient, 'account' | 'league'>,
    private logger?: Pick<Logger, 'warn' | 'info'>,
    options: { fetch?: typeof fetch } = {}
  ) {
    this.#fetch = options.fetch ?? globalThis.fetch
  }

  async roster(): Promise<Roster> {
    const response = await this.#fetch(INSALAN_TOURNAMENT.api, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    })
    if (!response.ok) throw new Error(`INSALAN answered ${response.status} for its team list`)
    const roster = parseRoster((await response.json()) as RawTournament)
    // Taken at its word, an empty list would delete every stored player.
    if (!roster.teams.some((team) => team.players.length > 0)) {
      throw new Error('INSALAN answered with no player in its team list')
    }
    return roster
  }

  /** Without `rosterEveryMs`, insalan.fr is asked for its list on this very pass. */
  async sync(
    now: DateTime = DateTime.utc(),
    { rosterEveryMs = 0 }: { rosterEveryMs?: number } = {}
  ): Promise<InsalanSyncReport> {
    const existing = await this.stored()

    let roster: Roster | null = null
    if (existing.length === 0 || (await this.rosterDue(now, rosterEveryMs))) {
      // Noted before asking, so a refusal waits for the next day as well.
      await this.noteRosterAsked(now)
      try {
        roster = await this.roster()
      } catch (error) {
        if (existing.length === 0) throw error
        this.logger?.warn(
          { err: (error as Error).message, players: existing.length },
          'insalan team list unavailable, refreshing the stored players'
        )
      }
    }

    const { rows, removed } = roster
      ? await this.store(roster, existing)
      : { rows: existing, removed: 0 }

    const tracked = await this.trackedPuuids()
    const ranks = new Map<string, LeagueEntryDto | null>()
    const report: InsalanSyncReport = {
      teams: roster?.teams.length ?? new Set(rows.map((row) => row.teamExternalId)).size,
      players: rows.length,
      ranked: 0,
      unranked: 0,
      notFound: 0,
      invalid: 0,
      failed: 0,
      removed,
      rosterRead: roster !== null,
    }

    for (const row of rows) {
      try {
        await this.rank(row, tracked, ranks, now)
      } catch (error) {
        // A dead key fails every player the same way: stop instead of spending the budget.
        if (error instanceof RiotKeyRejectedError) throw error
        report.failed++
        this.logger?.warn(
          { riotId: row.riotId, err: (error as Error).message },
          'insalan rank lookup failed'
        )
        continue
      }
      if (row.status === 'ranked') report.ranked++
      else if (row.status === 'unranked') report.unranked++
      else if (row.status === 'not-found') report.notFound++
      else if (row.status === 'invalid') report.invalid++
    }

    return report
  }

  /**
   * Stores a list an admin copied from insalan.fr. It stands for that day's
   * reading; the ranks are left to the next `sync`.
   */
  async importList(
    raw: RawTournament,
    now: DateTime = DateTime.utc()
  ): Promise<InsalanImportReport> {
    const existing = await this.stored()
    const { rows, removed } = await this.store(parseRoster(raw), existing)
    await this.noteRosterAsked(now)

    const teams = new Map(rows.map((row) => [row.teamExternalId, row.teamValidated]))
    return {
      teams: teams.size,
      validated: [...teams.values()].filter(Boolean).length,
      players: rows.length,
      added: rows.length - (existing.length - removed),
      removed,
    }
  }

  private stored(): Promise<LanEntrant[]> {
    return LanEntrant.query().where('tournament', INSALAN_TOURNAMENT.key).orderBy('id').exec()
  }

  private async noteRosterAsked(now: DateTime) {
    await Setting.updateOrCreate({ key: ROSTER_ASKED_SETTING }, { value: now.toISO() })
  }

  private async rosterDue(now: DateTime, everyMs: number): Promise<boolean> {
    const asked = await Setting.find(ROSTER_ASKED_SETTING)
    if (typeof asked?.value !== 'string') return true
    return now.toMillis() - Date.parse(asked.value) >= everyMs - ROSTER_SLACK_MS
  }

  /** Rewrites the stored entrants from the organiser's list. */
  private async store(roster: Roster, existing: LanEntrant[]) {
    const tournament = INSALAN_TOURNAMENT.key
    const byKey = new Map(existing.map((row) => [`${row.teamExternalId}|${row.riotId}`, row]))
    const kept = new Set<number>()

    const rows: LanEntrant[] = []
    for (const team of roster.teams) {
      for (const player of team.players) {
        const row = byKey.get(`${team.externalId}|${player.riotId}`) ?? new LanEntrant()
        row.merge({
          tournament,
          teamExternalId: team.externalId,
          teamName: team.name,
          teamValidated: team.validated,
          riotId: player.riotId,
          gameName: player.gameName,
          tagLine: player.tagLine,
          role: player.role,
          isCaptain: player.isCaptain,
          position: player.position,
        })
        if (!row.$isPersisted) row.status = 'pending'
        await row.save()
        kept.add(row.id)
        rows.push(row)
      }
    }

    const gone = existing.filter((row) => !kept.has(row.id))
    if (gone.length) {
      await LanEntrant.query()
        .whereIn(
          'id',
          gone.map((row) => row.id)
        )
        .delete()
    }

    return { rows, removed: gone.length }
  }

  /** Riot IDs Pasen already follows, so their puuid costs no call. */
  private async trackedPuuids(): Promise<Map<string, string>> {
    const accounts = await RiotAccount.query().select('game_name', 'tag_line', 'puuid')
    return new Map(
      accounts.map((account) => [riotIdKey(account.gameName, account.tagLine), account.puuid])
    )
  }

  private async rank(
    row: LanEntrant,
    tracked: Map<string, string>,
    ranks: Map<string, LeagueEntryDto | null>,
    now: DateTime
  ) {
    if (!row.gameName || !row.tagLine) {
      row.merge({
        status: 'invalid',
        puuid: null,
        tier: null,
        rank: null,
        leaguePoints: null,
        wins: null,
        losses: null,
      })
      await row.save()
      return
    }

    const key = riotIdKey(row.gameName, row.tagLine)
    row.puuid = tracked.get(key) ?? row.puuid
    if (!row.puuid) {
      row.puuid = await this.resolve(row.gameName, row.tagLine)
      if (!row.puuid) {
        row.merge({
          status: 'not-found',
          tier: null,
          rank: null,
          leaguePoints: null,
          wins: null,
          losses: null,
        })
        await row.save()
        return
      }
    }

    let solo: LeagueEntryDto | null
    try {
      solo = await this.solo(row.puuid, ranks)
    } catch (error) {
      // A puuid from before an API key change no longer decrypts: look the name up again, once.
      if (!(error instanceof RiotApiError) || error.status !== 400) throw error
      ranks.delete(row.puuid)
      row.puuid = await this.resolve(row.gameName, row.tagLine)
      if (!row.puuid) {
        row.merge({
          status: 'not-found',
          tier: null,
          rank: null,
          leaguePoints: null,
          wins: null,
          losses: null,
        })
        await row.save()
        return
      }
      solo = await this.solo(row.puuid, ranks)
    }

    row.merge({
      status: solo ? 'ranked' : 'unranked',
      tier: solo?.tier ?? null,
      rank: solo?.rank ?? null,
      leaguePoints: solo?.leaguePoints ?? null,
      wins: solo?.wins ?? null,
      losses: solo?.losses ?? null,
      rankCheckedAt: now,
    })
    await row.save()
  }

  private async resolve(gameName: string, tagLine: string): Promise<string | null> {
    try {
      const account = await this.riot.account.byRiotId(gameName, tagLine, PLATFORM, {
        priority: 'background',
      })
      return account.puuid
    } catch (error) {
      if (error instanceof RiotNotFoundError) return null
      throw error
    }
  }

  /** One call per puuid per pass, even for someone listed in two teams. */
  private async solo(puuid: string, ranks: Map<string, LeagueEntryDto | null>) {
    if (!ranks.has(puuid)) {
      const entries = await this.riot.league.entriesByPuuid(puuid, PLATFORM, {
        priority: 'background',
      })
      ranks.set(puuid, entries.find((entry) => entry.queueType === 'RANKED_SOLO_5x5') ?? null)
    }
    return ranks.get(puuid) ?? null
  }
}
