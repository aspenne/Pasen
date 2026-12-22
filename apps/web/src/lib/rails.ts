import type { QueueScope } from '@pasen/shared'

import type { Board, GroupOverview, MemberTotals } from '@/lib/api'
import { rankScore, rankedQueueFor } from '@/lib/format'

type Member = GroupOverview['members'][number]

/**
 * The roster in standing order, for the filter in use: ladder rank for the
 * ranked queues, first places in Arena (no ladder, podiums count as wins), and
 * most wins in customs. Each member keeps their original index, which their
 * colour follows - reordering the list must not repaint the group.
 */
export function rosterOrder(members: Member[], scope: QueueScope): { member: Member; index: number }[] {
  const queueType = rankedQueueFor(scope)
  const standing = (member: Member) =>
    scope === 'arena'
      ? // Riot's Arena God count first, the firsts seen here to split a tie; unknown last.
        (member.arenaGod ?? -1) * 10_000 + member.totals.firstPlaces
      : scope === 'custom'
        ? member.totals.wins + member.totals.winRate / 1000
        : rankScore(member.ranks.find((rank) => rank.queueType === queueType))

  return members
    .map((member, index) => ({ member, index }))
    .sort((a, b) => standing(b.member) - standing(a.member) || a.index - b.index)
}

/** Boards that are a rate: a 100 % on three games is not a week's best. */
const RATE_BOARDS = new Set(['winRate', 'kda', 'csPerMinute', 'visionPerGame', 'deathsPerGame'])

/** Whether a board needs a minimum of games to mean anything. */
export const isRateBoard = (board: Board) => RATE_BOARDS.has(board.key)

/** A board's top entries, three unless told otherwise, leaving out anyone under the minimum games on a rate board. */
export function boardLeaders(board: Board, totals: MemberTotals[], minimumGames: number, limit = 3) {
  const games = new Map(totals.map((total) => [total.memberSlug, total.games]))
  return board.entries
    .filter((entry) => !isRateBoard(board) || (games.get(entry.memberSlug) ?? 0) >= minimumGames)
    .slice(0, limit)
}

export type TierBand = { tier: string | null; members: { member: Member; index: number }[] }

/**
 * The roster cut into bands by ladder tier, highest first, each in standing
 * order, the unranked last. Empty tiers are left out.
 */
export function tierBands(members: Member[], scope: QueueScope): TierBand[] {
  const queueType = rankedQueueFor(scope)
  const ordered = members
    .map((member, index) => ({ member, index }))
    .sort(
      (a, b) =>
        rankScore(b.member.ranks.find((rank) => rank.queueType === queueType)) -
          rankScore(a.member.ranks.find((rank) => rank.queueType === queueType)) || a.index - b.index
    )
  const bands: TierBand[] = []
  for (const entry of ordered) {
    const tier = entry.member.ranks.find((rank) => rank.queueType === queueType)?.tier?.toUpperCase() ?? null
    const last = bands.at(-1)
    if (last && last.tier === tier) last.members.push(entry)
    else bands.push({ tier, members: [entry] })
  }
  return bands
}
