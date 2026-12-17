import type { MemberTotals } from '@/lib/api'

export type ComparisonRow = {
  key: keyof MemberTotals
  label: string
  player: number
  average: number
  best: number
  format: (value: number) => string
}

const fixed = (digits: number) => (value: number) => value.toFixed(digits)
const whole = (value: number) => Math.round(value).toLocaleString('en-GB')

const ROWS: { key: keyof MemberTotals; label: string; format: (value: number) => string }[] = [
  { key: 'kda', label: 'KDA', format: fixed(2) },
  { key: 'csPerMinute', label: 'CS per minute', format: fixed(1) },
  { key: 'winRate', label: 'Win rate', format: (value) => `${Math.round(value)}%` },
  { key: 'visionPerGame', label: 'Vision score', format: fixed(1) },
  { key: 'games', label: 'Games', format: whole },
  { key: 'championsPlayed', label: 'Champion pool', format: whole },
]

/**
 * A player's figures beside the group's average and its best, over the members
 * who played at least one game in the scope. Arena has no CS to speak of.
 */
export function compareToGroup(player: MemberTotals, roster: MemberTotals[], arena = false): ComparisonRow[] {
  const played = roster.filter((entry) => entry.games > 0)
  return ROWS.filter((row) => !(arena && row.key === 'csPerMinute')).map((row) => {
    const values = played.map((entry) => Number(entry[row.key]))
    return {
      ...row,
      player: Number(player[row.key]),
      average: values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length,
      best: values.length === 0 ? 0 : Math.max(...values),
    }
  })
}
