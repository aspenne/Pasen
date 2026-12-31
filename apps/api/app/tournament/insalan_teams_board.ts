import { ladderPoints, type DraftRole } from '@pasen/shared'

import type { LanEntrantRole, LanEntrantStatus } from '#models/lan_entrant'
import { INSALAN_SYNC_EVERY_MS, INSALAN_TOURNAMENT, riotIdKey } from '#tournament/insalan_roster'

/** What the board needs from a stored entrant. */
export type EntrantRow = {
  teamExternalId: number
  teamName: string
  teamValidated: boolean
  riotId: string
  gameName: string | null
  tagLine: string | null
  role: LanEntrantRole
  isCaptain: boolean
  position: number
  puuid: string | null
  status: LanEntrantStatus
  tier: string | null
  rank: string | null
  leaguePoints: number | null
  wins: number | null
  losses: number | null
  rankCheckedAt: Date | null
  lane: DraftRole | null
  laneGames: number | null
  laneSample: number | null
}

/** A group member's account, to point an entrant at their Pasen profile. */
export type MemberAccount = { memberSlug: string; puuid: string; gameName: string; tagLine: string }

export type TeamsBoardPlayer = {
  riotId: string
  role: LanEntrantRole
  isCaptain: boolean
  status: LanEntrantStatus
  tier: string | null
  rank: string | null
  leaguePoints: number | null
  wins: number | null
  losses: number | null
  /** The rank on the ladder scale; null when unranked or unknown. */
  points: number | null
  /** Set when the player is one of the group's members. */
  memberSlug: string | null
  /** The lane they play most, in `laneGames` of the `laneSample` ranked games read. */
  lane: DraftRole | null
  laneGames: number | null
  laneSample: number | null
}

export type TeamsBoardTeam = {
  /** Place in the overall ranking, by average elo; null for a team nobody in which is ranked. */
  place: number | null
  externalId: number
  name: string
  validated: boolean
  /** Average of the ranked starters on the ladder scale. Substitutes do not count. */
  averagePoints: number | null
  rankedPlayers: number
  starters: number
  /** At least one of the group's members plays in it. */
  ours: boolean
  players: TeamsBoardPlayer[]
}

export type TeamsBoard = {
  tournament: {
    name: string
    page: string
    teams: number
    validatedTeams: number
    players: number
    /** When the ranks were last read, or null before the first sync. */
    checkedAt: string | null
    /**
     * When the worker next reads the ranks: its scheduler's own next run when
     * known, else an interval after the last read. Null before the first read.
     */
    nextCheckAt: string | null
  }
  teams: TeamsBoardTeam[]
}

export function teamsBoard(
  rows: EntrantRow[],
  members: MemberAccount[],
  scheduledNext: Date | null = null
): TeamsBoard {
  const memberByPuuid = new Map(members.map((m) => [m.puuid, m.memberSlug]))
  const memberByRiotId = new Map(
    members.map((m) => [riotIdKey(m.gameName, m.tagLine), m.memberSlug])
  )
  const memberOf = (row: EntrantRow) =>
    (row.puuid && memberByPuuid.get(row.puuid)) ||
    (row.gameName && row.tagLine && memberByRiotId.get(riotIdKey(row.gameName, row.tagLine))) ||
    null

  const byTeam = new Map<number, EntrantRow[]>()
  for (const row of rows) {
    const list = byTeam.get(row.teamExternalId) ?? []
    list.push(row)
    byTeam.set(row.teamExternalId, list)
  }

  const teams = [...byTeam.values()].map((list): Omit<TeamsBoardTeam, 'place'> => {
    const players = list
      .map((row): TeamsBoardPlayer & { position: number } => ({
        riotId: row.riotId,
        role: row.role,
        isCaptain: row.isCaptain,
        status: row.status,
        tier: row.tier,
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        wins: row.wins,
        losses: row.losses,
        points: row.status === 'ranked' ? ladderPoints(row) : null,
        memberSlug: memberOf(row),
        lane: row.lane,
        laneGames: row.laneGames,
        laneSample: row.laneSample,
        position: row.position,
      }))
      // Starters first, each group by rank, the unranked in listed order after.
      .sort(
        (a, b) =>
          Number(a.role === 'substitute') - Number(b.role === 'substitute') ||
          (b.points ?? -1) - (a.points ?? -1) ||
          a.position - b.position
      )
      .map(({ position: _position, ...player }) => player)

    const starters = players.filter((p) => p.role === 'player')
    const ranked = starters.map((p) => p.points).filter((p): p is number => p !== null)
    return {
      externalId: list[0].teamExternalId,
      name: list[0].teamName,
      validated: list[0].teamValidated,
      averagePoints: ranked.length
        ? Math.round(ranked.reduce((a, b) => a + b, 0) / ranked.length)
        : null,
      rankedPlayers: ranked.length,
      starters: starters.length,
      ours: players.some((p) => p.memberSlug !== null),
      players,
    }
  })

  teams.sort(
    (a, b) =>
      (b.averagePoints ?? -1) - (a.averagePoints ?? -1) ||
      Number(b.validated) - Number(a.validated) ||
      a.name.localeCompare(b.name, 'fr')
  )

  let place = 0
  const placed = teams.map((team) => ({
    place: team.averagePoints === null ? null : ++place,
    ...team,
  }))

  const checked = rows.map((row) => row.rankCheckedAt?.getTime() ?? 0).filter((t) => t > 0)
  const lastChecked = checked.length ? Math.max(...checked) : null
  const next =
    scheduledNext ?? (lastChecked === null ? null : new Date(lastChecked + INSALAN_SYNC_EVERY_MS))
  return {
    tournament: {
      name: 'INSALAN',
      page: INSALAN_TOURNAMENT.page,
      teams: placed.length,
      validatedTeams: placed.filter((team) => team.validated).length,
      players: rows.length,
      checkedAt: lastChecked === null ? null : new Date(lastChecked).toISOString(),
      nextCheckAt: next?.toISOString() ?? null,
    },
    teams: placed,
  }
}
