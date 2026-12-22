import type { QueueScope } from '@pasen/shared'

import type { CustomGame, CustomStanding } from '@/lib/api'

/** The site-wide filter that shows customs only. */
export const CUSTOM_SCOPE: QueueScope = 'custom'

/**
 * The side that won, or an honest blank when the capture ended without
 * saying - shared by every place that lists customs, so they never disagree.
 */
export function customResult(game: CustomGame): { text: string; tone: string } {
  const winner = game.teams.find((team) => team.won)
  if (!game.resultKnown || !winner) return { text: 'Result not captured', tone: 'text-ink-dim' }
  return {
    text: winner.side === 'ORDER' ? 'Blue side won' : 'Red side won',
    tone: winner.side === 'ORDER' ? 'text-win' : 'text-loss',
  }
}

/**
 * The name someone gave a custom, or null. Most labels only repeat the date and
 * the game's number ("Game custom 06/11/2026 Game 2"), which the list already
 * says by grouping the games by night.
 */
export function customName(game: Pick<CustomGame, 'label'>): string | null {
  const label = game.label?.trim()
  if (!label || /^(?:(?:game|custom|[\d/.-]+)\s*)+$/i.test(label)) return null
  return label
}

export type CustomNight = { date: string; games: CustomGame[]; blueWins: number; redWins: number }

/** Games before this hour belong to the evening before. */
const NIGHT_ENDS_AT = 6

/** The list cut into evenings, keeping its order: a game at 00:30 closes the night it began in. */
export function customNights(games: CustomGame[], timezone: string): CustomNight[] {
  const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: timezone })
  const nights: CustomNight[] = []
  for (const game of games) {
    const date = dayOf.format(new Date(Date.parse(game.playedAt) - NIGHT_ENDS_AT * 3_600_000))
    let night = nights.at(-1)
    if (night?.date !== date) nights.push((night = { date, games: [], blueWins: 0, redWins: 0 }))
    night.games.push(game)
    const winner = game.resultKnown ? game.teams.find((team) => team.won)?.side : undefined
    if (winner === 'ORDER') night.blueWins++
    if (winner === 'CHAOS') night.redWins++
  }
  return nights
}

/** The custom behind a mirrored match id ("CUSTOM_12"), or null for a Riot game. */
export function customGameIdOf(matchId: string): string | null {
  const match = /^CUSTOM_(\d+)$/.exec(matchId)
  return match ? match[1] : null
}

/**
 * Shared places for a real tie. Five players on the same record shown as
 * 1 to 5 states an order that only the alphabet decided; "1" for all five,
 * then 6, is what a table of equals actually says.
 */
export function standingPlaces(standings: CustomStanding[]): number[] {
  return standings.map((row) => {
    const first = standings.findIndex(
      (other) => other.wins === row.wins && other.winRate === row.winRate && other.games === row.games
    )
    return first + 1
  })
}

/** A member's inhouse record and where it puts them, or null before their first settled custom. */
export function inhouseRecordOf(standings: CustomStanding[], memberSlug: string) {
  const index = standings.findIndex((row) => row.memberSlug === memberSlug)
  if (index === -1) return null
  const row = standings[index]
  return {
    wins: row.wins,
    losses: row.losses,
    games: row.games,
    winRate: row.winRate,
    place: standingPlaces(standings)[index],
    of: standings.length,
  }
}
