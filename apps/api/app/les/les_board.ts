import { ladderPoints } from '@pasen/shared'
import { DateTime } from 'luxon'

/**
 * Road to a LAN: LP won in Solo/Duo from a start date until the LAN, account
 * by account, with each LAN team's score.
 *
 * Built from the hourly rank readings alone. LP come from the ladder scale, so
 * a promotion counts its real LP; games come from the win and loss counters
 * Riot keeps, not from the games Pasen happened to fetch.
 */
export type LanTeam = { key: string; name: string; members: readonly string[] }

export type LanEvent = {
  key: string
  name: string
  startsAt: Date
  /** The LAN day: the board freezes when it starts. */
  endsAt: Date
  teams: readonly LanTeam[]
}

const paris = (year: number, month: number, day: number) =>
  DateTime.fromObject({ year, month, day }, { zone: 'Europe/Paris' }).toJSDate()

/** Lyon e-Sport: from the 1st of October to the LAN, ARIGAFION split in two. */
export const LES_EVENT: LanEvent = {
  key: 'les',
  name: 'Lyon e-Sport',
  startsAt: paris(2026, 10, 1),
  endsAt: paris(2026, 11, 13),
  teams: [
    {
      key: 'honest',
      name: 'Honnêtes & Gourmets',
      members: ['noah', 'homme-vide', 'matiou-goat', 'froslass', 'xm1014-camembert'],
    },
    {
      key: 'hungry',
      name: 'Malhonnêtes & Affamés',
      members: ['3c-patate-chaude', 'adam-le-gourmand', 'prince-bojji', 'loris-la-malice', 'koko'],
    },
  ],
}

/** INSALAN: from the 14th of December to the LAN on the 6th of March, three teams. */
export const INSALAN_EVENT: LanEvent = {
  key: 'insalan',
  name: 'INSALAN',
  startsAt: paris(2026, 12, 14),
  endsAt: paris(2027, 3, 6),
  teams: [
    {
      key: 'honest',
      name: 'Honnêtes & Gourmets',
      members: ['noah', 'homme-vide', 'matiou-goat', 'froslass', 'xm1014-camembert'],
    },
    {
      key: 'hungry',
      name: 'Malhonnêtes & Affamés',
      members: ['chaf', 'adam-le-gourmand', 'prince-bojji', 'loris-la-malice', 'koko'],
    },
    {
      key: 'third',
      name: 'Équipe 3',
      members: ['nay', '3c-patate-chaude', 'lfr-daze', 'karbbone', 'azizes'],
    },
  ],
}

export const LAN_EVENTS: Record<string, LanEvent> = { les: LES_EVENT, insalan: INSALAN_EVENT }

export type LesAccount = {
  id: number
  memberSlug: string
  displayName: string
  riotId: string
  profileIconId: number | null
}

/** One Solo/Duo reading of an account's rank. */
export type LesReading = {
  accountId: number
  capturedAt: Date
  tier: string | null
  rank: string | null
  leaguePoints: number
  wins: number
  losses: number
}

type Rank = { tier: string | null; rank: string | null; leaguePoints: number }

export type LesEntry = {
  memberSlug: string
  displayName: string
  riotId: string
  profileIconId: number | null
  start: Rank | null
  current: Rank | null
  lpGained: number
  games: number
  wins: number
  losses: number
  /** Set when the account has no reading before the event: where its count starts. */
  since: string | null
  /** The member's LAN team; null for someone not going. */
  team: string | null
}

export type LesTeamTotals = {
  key: string
  name: string
  lpGained: number
  games: number
  activeAccounts: number
  accounts: number
  /**
   * The team's average rank on the ladder scale: each member counts once, at
   * their best account's current rank. Null while nobody in it is ranked.
   */
  averagePoints: number | null
  rankedMembers: number
  members: number
}

export type LesBoard = {
  event: { key: string; name: string; startsAt: string; endsAt: string; finished: boolean }
  totals: { lpGained: number; games: number; activeAccounts: number; accounts: number }
  /** Each LAN team's score: its accounts' LP won, losses included. */
  teams: LesTeamTotals[]
  entries: LesEntry[]
}

/** Each member once, at their best account's current rank, averaged. */
function averageRank(team: LanTeam, entries: LesEntry[]) {
  const best = new Map<string, number>()
  for (const entry of entries) {
    const points = ladderPoints(entry.current)
    if (points === null) continue
    best.set(entry.memberSlug, Math.max(best.get(entry.memberSlug) ?? -Infinity, points))
  }
  const ranked = team.members
    .map((slug) => best.get(slug))
    .filter((p): p is number => p !== undefined)
  return {
    averagePoints: ranked.length
      ? Math.round(ranked.reduce((a, b) => a + b, 0) / ranked.length)
      : null,
    rankedMembers: ranked.length,
    members: team.members.length,
  }
}

function sum(entries: LesEntry[]) {
  return {
    lpGained: entries.reduce((total, e) => total + e.lpGained, 0),
    games: entries.reduce((total, e) => total + e.games, 0),
    activeAccounts: entries.filter((e) => e.games > 0).length,
    accounts: entries.length,
  }
}

const rankOf = (r: LesReading): Rank => ({
  tier: r.tier,
  rank: r.rank,
  leaguePoints: r.leaguePoints,
})

export function eventBoard(
  event: LanEvent,
  accounts: LesAccount[],
  readings: LesReading[],
  now: Date
): LesBoard {
  const start = event.startsAt.getTime()
  const end = event.endsAt.getTime()
  const teamOf = (memberSlug: string) =>
    event.teams.find((team) => team.members.includes(memberSlug))?.key ?? null
  // Once the LAN starts, the board is the final standings: nothing after it counts.
  const cutoff = Math.min(now.getTime(), end)

  const byAccount = new Map<number, LesReading[]>()
  for (const r of readings) {
    const list = byAccount.get(r.accountId) ?? []
    list.push(r)
    byAccount.set(r.accountId, list)
  }

  const entries = accounts.map((account): LesEntry => {
    const own = (byAccount.get(account.id) ?? [])
      .filter((r) => r.capturedAt.getTime() <= cutoff)
      .sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime())

    const before = own.filter((r) => r.capturedAt.getTime() <= start).at(-1)
    // Added after the start: its count begins at its first reading, and the page says so.
    const first = before ?? own.find((r) => r.capturedAt.getTime() > start)
    const last = own.at(-1)

    const base = {
      memberSlug: account.memberSlug,
      displayName: account.displayName,
      riotId: account.riotId,
      profileIconId: account.profileIconId,
      team: teamOf(account.memberSlug),
    }
    if (!first || !last) {
      return {
        ...base,
        start: null,
        current: null,
        lpGained: 0,
        games: 0,
        wins: 0,
        losses: 0,
        since: null,
      }
    }

    const from = ladderPoints(rankOf(first))
    const to = ladderPoints(rankOf(last))
    const wins = Math.max(0, last.wins - first.wins)
    const losses = Math.max(0, last.losses - first.losses)
    return {
      ...base,
      start: rankOf(first),
      current: rankOf(last),
      lpGained: from !== null && to !== null ? to - from : 0,
      games: wins + losses,
      wins,
      losses,
      since: before ? null : first.capturedAt.toISOString(),
    }
  })

  entries.sort(
    (a, b) =>
      b.lpGained - a.lpGained ||
      b.games - a.games ||
      a.displayName.localeCompare(b.displayName, 'en') ||
      a.riotId.localeCompare(b.riotId, 'en')
  )

  return {
    event: {
      key: event.key,
      name: event.name,
      startsAt: event.startsAt.toISOString(),
      endsAt: event.endsAt.toISOString(),
      finished: now.getTime() >= end,
    },
    totals: sum(entries),
    teams: event.teams.map((team) => {
      const own = entries.filter((e) => e.team === team.key)
      return { key: team.key, name: team.name, ...sum(own), ...averageRank(team, own) }
    }),
    entries,
  }
}

/** The Lyon e-Sport board, as it always was. */
export const lesBoard = (accounts: LesAccount[], readings: LesReading[], now: Date) =>
  eventBoard(LES_EVENT, accounts, readings, now)
