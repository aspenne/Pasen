import { describe, expect, it } from 'vitest'

import type { MemberTotals } from '@/lib/api'
import { compareToGroup } from '@/lib/compare'

const totals = (slug: string, games: number, kda: number) =>
  ({ memberSlug: slug, games, kda, csPerMinute: 6, winRate: 50, visionPerGame: 20, championsPlayed: 5 }) as MemberTotals

describe('compareToGroup', () => {
  it('sets the player beside the average and the best of those who played', () => {
    const roster = [totals('a', 10, 2), totals('b', 20, 4), totals('idle', 0, 0)]
    const kda = compareToGroup(roster[0], roster).find((row) => row.key === 'kda')
    expect(kda).toMatchObject({ player: 2, average: 3, best: 4 })
    expect(kda?.format(3)).toBe('3.00')
  })

  it('leaves CS out of Arena', () => {
    const roster = [totals('a', 10, 2)]
    expect(compareToGroup(roster[0], roster, true).map((row) => row.key)).not.toContain('csPerMinute')
  })
})
