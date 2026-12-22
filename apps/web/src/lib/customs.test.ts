import { describe, expect, it } from 'vitest'

import type { CustomGame, CustomStanding } from '@/lib/api'
import { customName, customNights, inhouseRecordOf, standingPlaces } from '@/lib/customs'

function row(key: string, wins: number, games: number, memberSlug: string | null = key): CustomStanding {
  return {
    key,
    memberSlug,
    name: key,
    wins,
    losses: games - wins,
    games,
    winRate: Math.round((wins / games) * 1000) / 10,
  }
}

// Sorted the way the API sends them: most wins first.
const standings = [row('a', 5, 9), row('b', 3, 4), row('c', 3, 4), row('d', 1, 5), row('friend', 1, 2, null)]

describe('standingPlaces', () => {
  it('shares a place between equal records', () => {
    expect(standingPlaces(standings)).toEqual([1, 2, 2, 4, 5])
  })
})

describe('inhouseRecordOf', () => {
  it("gives a member's record and their place among everyone", () => {
    expect(inhouseRecordOf(standings, 'c')).toEqual({
      wins: 3,
      losses: 1,
      games: 4,
      winRate: 75,
      place: 2,
      of: 5,
    })
  })

  it('is null for a member who never played a settled custom', () => {
    expect(inhouseRecordOf(standings, 'nobody')).toBeNull()
  })
})

describe('customName', () => {
  it('drops the labels that only repeat the date and the number', () => {
    for (const label of [null, '', 'Game custom', 'Game custom 06/11/2026 Game 2', '09/10/2026 Game 3', 'Custom  07/09/26']) {
      expect(customName({ label })).toBeNull()
    }
  })

  it('keeps a name someone chose', () => {
    expect(customName({ label: 'Finale du tournoi' })).toBe('Finale du tournoi')
    expect(customName({ label: 'Game 5 of the final' })).toBe('Game 5 of the final')
  })
})

describe('customNights', () => {
  const custom = (playedAt: string, winner: 'ORDER' | 'CHAOS' | null) =>
    ({
      playedAt,
      resultKnown: winner !== null,
      teams: ['ORDER', 'CHAOS'].map((side) => ({ side, won: winner === null ? null : side === winner })),
    }) as unknown as CustomGame

  it('puts a game after midnight in the evening it closed, and counts each side', () => {
    const nights = customNights(
      [
        custom('2026-11-16T23:01:00Z', 'CHAOS'), // 00:01 on the 17th in Paris
        custom('2026-11-16T22:16:00Z', 'ORDER'),
        custom('2026-11-11T22:36:00Z', null),
      ],
      'Europe/Paris'
    )
    expect(nights.map((n) => [n.date, n.games.length, n.blueWins, n.redWins])).toEqual([
      ['2026-11-16', 2, 1, 1],
      ['2026-11-11', 1, 0, 0],
    ])
  })
})
