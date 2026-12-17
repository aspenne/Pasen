import type { ActivityDay } from '@/lib/api'

/** The group's own today, which is not the browser's if someone is travelling. */
export function todayIn(timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date())
}

export type CalendarCell = { date: string; games: number; level: 0 | 1 | 2 | 3 | 4 }
export type CalendarWeek = { cells: (CalendarCell | null)[]; month: string | null }

/** How dark a day is: none, then under 15, under 30, under 50, and 50 or more. */
export function activityLevel(games: number): CalendarCell['level'] {
  if (games <= 0) return 0
  if (games < 15) return 1
  if (games < 30) return 2
  if (games < 50) return 3
  return 4
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * A year of days as columns of weeks, Monday on top, ending on the week of
 * `today`. Days after today are left empty. Each week names its month when the
 * month starts in it, for the labels above the grid.
 */
export function calendarWeeks(days: ActivityDay[], today: string, weeks = 53): CalendarWeek[] {
  const games = new Map(days.map((day) => [day.date, day.games]))
  const end = new Date(`${today}T12:00:00Z`)
  // Back to the Monday of today's week, then to the first week shown.
  const monday = new Date(end)
  monday.setUTCDate(end.getUTCDate() - ((end.getUTCDay() + 6) % 7) - (weeks - 1) * 7)

  const result: CalendarWeek[] = []
  for (let week = 0; week < weeks; week++) {
    const cells: (CalendarCell | null)[] = []
    let month: string | null = null
    for (let day = 0; day < 7; day++) {
      const date = new Date(monday)
      date.setUTCDate(monday.getUTCDate() + week * 7 + day)
      const key = iso(date)
      if (key > today) {
        cells.push(null)
        continue
      }
      if (date.getUTCDate() === 1 || (week === 0 && day === 0)) {
        month = date.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
      }
      const count = games.get(key) ?? 0
      cells.push({ date: key, games: count, level: activityLevel(count) })
    }
    result.push({ cells, month })
  }
  return result
}
