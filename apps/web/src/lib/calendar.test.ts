import { describe, expect, it } from 'vitest'

import { activityLevel, calendarWeeks } from '@/lib/calendar'

describe('activityLevel', () => {
  it('steps at 15, 30 and 50 games', () => {
    expect([0, 1, 14, 15, 29, 30, 49, 50, 90].map(activityLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
})

describe('calendarWeeks', () => {
  it('ends on the week of today, Monday on top, nothing after today', () => {
    // 2026-12-17 is a Thursday.
    const weeks = calendarWeeks([{ date: '2026-12-16', games: 20, memberGames: 20, wins: 10 }], '2026-12-17', 2)
    expect(weeks).toHaveLength(2)
    const last = weeks[1].cells
    expect(last[0]?.date).toBe('2026-12-14')
    expect(last[2]).toMatchObject({ date: '2026-12-16', games: 20, level: 2 })
    expect(last[3]?.date).toBe('2026-12-17')
    expect(last[4]).toBeNull()
  })

  it('names a month on the week it starts in', () => {
    const weeks = calendarWeeks([], '2026-12-17', 3)
    // The first week runs 30 Nov to 6 Dec: December starts in it.
    expect(weeks.map((week) => week.month)).toEqual(['Dec', null, null])
  })
})
