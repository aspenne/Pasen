import type { LesBoard } from '@/lib/api'

const DAY = 86_400_000

/** Where an account added after the start begins counting. */
export function sinceLabel(since: string): string {
  return `since added on ${new Date(since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })}`
}

type Entry = LesBoard['entries'][number]

/** Who the standings show: every LAN team (the default), one team by its key, or the whole group. */
export type LesFilter = 'teams' | 'everyone' | (string & {})

export function entriesFor(entries: Entry[], filter: LesFilter): Entry[] {
  if (filter === 'everyone') return entries
  if (filter === 'teams') return entries.filter((entry) => entry.team !== null)
  return entries.filter((entry) => entry.team === filter)
}

/** A point on the ladder scale as its tier, for colouring: 2850 is "MASTER". */
export function tierOfPoints(points: number): string {
  const tiers = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND']
  return points >= tiers.length * 400 ? 'MASTER' : tiers[Math.floor(Math.max(0, points) / 400)]
}

/** "14 December", in the LAN's own time zone. */
export function lanDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })
}

/** "INSALAN starts on 6 March, in 81 days", or where it stands once it has. */
export function lanCountdown(event: { name: string; endsAt: string }, now: number = Date.now()): string {
  const left = Date.parse(event.endsAt) - now
  const days = Math.ceil(left / DAY)
  if (left > DAY) return `${event.name} starts on ${lanDay(event.endsAt)}, in ${days} days`
  if (left > 0) return `${event.name} starts tomorrow`
  return left > -DAY ? `${event.name} is today` : `${event.name} is over: final standings`
}
