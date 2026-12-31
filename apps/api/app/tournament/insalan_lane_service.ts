import type { Logger } from '@adonisjs/core/logger'
import { DRAFT_ROLES, type DraftRole } from '@pasen/shared'
import { DateTime } from 'luxon'

import LanEntrant from '#models/lan_entrant'
import type { RiotClient } from '#riot/client'
import { RiotKeyRejectedError } from '#riot/errors'
import type { MatchDto } from '#riot/types'
import { INSALAN_TOURNAMENT } from '#tournament/insalan_roster'

const PLATFORM = 'euw1' as const

/** Enough games to tell a main role from an autofill, at one Riot call each. */
const GAMES = 10

/** A pass costs up to this many players times GAMES + 1 calls. */
const PLAYERS_PER_PASS = 5

/** A main role barely moves: reading it again every week is plenty. */
const AGAIN_AFTER = { days: 7 }
const RETRY_AFTER = { hours: 1 }

/**
 * Which lane each INSALAN player plays. The organiser does not ask for it, so
 * it is read from the last ranked games, a few players at a time: this is the
 * least urgent user of the Riot budget.
 */
export class InsalanLaneService {
  constructor(
    private riot: Pick<RiotClient, 'match'>,
    private logger?: Pick<Logger, 'warn'>
  ) {}

  /** Reads the players whose lane is due, never read first. Returns how many. */
  async readDue(now: DateTime = DateTime.utc()): Promise<number> {
    const due = await LanEntrant.query()
      .where('tournament', INSALAN_TOURNAMENT.key)
      .whereNotNull('puuid')
      .where((query) => {
        query.whereNull('lane_due_at').orWhere('lane_due_at', '<=', now.toJSDate())
      })
      .orderByRaw('lane_due_at asc nulls first, id asc')
      .limit(PLAYERS_PER_PASS)

    // Teammates queue together: a game they share is read once.
    const matches = new Map<string, MatchDto>()
    for (const row of due) {
      try {
        const lanes = await this.lanes(row.puuid!, matches)
        row.merge({ ...mainLane(lanes), laneDueAt: now.plus(AGAIN_AFTER) })
      } catch (error) {
        // A dead key fails every player the same way.
        if (error instanceof RiotKeyRejectedError) throw error
        this.logger?.warn(
          { riotId: row.riotId, err: (error as Error).message },
          'insalan lane lookup failed'
        )
        row.laneDueAt = now.plus(RETRY_AFTER)
      }
      await row.save()
    }
    return due.length
  }

  /** The lanes of the last ranked games, newest first. */
  private async lanes(puuid: string, matches: Map<string, MatchDto>): Promise<DraftRole[]> {
    const options = { priority: 'background' } as const
    const ids = await this.riot.match.idsByPuuid(
      puuid,
      PLATFORM,
      { count: GAMES, type: 'ranked' },
      options
    )
    const lanes: DraftRole[] = []
    for (const id of ids) {
      const match = matches.get(id) ?? (await this.riot.match.byId(id, PLATFORM, options))
      matches.set(id, match)
      const played = match.info.participants.find((p) => p.puuid === puuid)?.teamPosition
      const lane = DRAFT_ROLES.find((role) => role === played)
      if (lane) lanes.push(lane)
    }
    return lanes
  }
}

/** The lane played most; on a tie, the one played last. */
function mainLane(lanes: DraftRole[]) {
  const count = (lane: DraftRole) => lanes.filter((l) => l === lane).length
  // `sort` is stable and the list is newest first, which settles ties.
  const [lane = null] = [...new Set(lanes)].sort((a, b) => count(b) - count(a))
  return {
    lane,
    laneGames: lane ? count(lane) : null,
    laneSample: lane ? lanes.length : null,
  }
}
