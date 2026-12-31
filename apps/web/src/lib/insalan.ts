import type { InsalanPlayer, InsalanTeamsBoard } from '@/lib/api'
import type { RoleFilter } from '@/lib/roles'

type Team = InsalanTeamsBoard['teams'][number]

/** What to write where a player has no rank to show. */
export function statusLabel(player: Pick<InsalanPlayer, 'status'>): string {
  switch (player.status) {
    case 'unranked':
      return 'Unranked'
    case 'not-found':
      return 'Riot ID not found on EUW'
    case 'invalid':
      return 'No #TAG on INSALAN'
    case 'pending':
      return 'Not read yet'
    default:
      return ''
  }
}

/** "58% · 40 games", or null when the player has no Solo/Duo record. */
export function recordLabel(player: Pick<InsalanPlayer, 'wins' | 'losses'>): string | null {
  const games = (player.wins ?? 0) + (player.losses ?? 0)
  if (games === 0) return null
  return `${Math.round(((player.wins ?? 0) / games) * 100)}% · ${games} games`
}

export type RankedPlayer = InsalanPlayer & { team: Pick<Team, 'name' | 'externalId' | 'ours' | 'validated'> }

/**
 * Every listed player in one ladder, highest rank first; the unranked follow
 * in team order. A substitute counts here: this is about players, not teams.
 * With a role, only the players who mostly play it.
 */
export function playersLadder(teams: Team[], role: RoleFilter = 'ALL'): RankedPlayer[] {
  const all = teams.flatMap((team) =>
    team.players.map((player) => ({
      ...player,
      team: { name: team.name, externalId: team.externalId, ours: team.ours, validated: team.validated },
    }))
  )
  return all
    .filter((player) => role === 'ALL' || player.lane === role)
    .map((player, index) => ({ player, index }))
    .sort((a, b) => (b.player.points ?? -1) - (a.player.points ?? -1) || a.index - b.index)
    .map(({ player }) => player)
}

/**
 * Time left until the next refresh, as a clock: "47:05", or "1:02:09" past an
 * hour. Null once it is due, when the page says the update is on its way.
 */
export function countdownClock(nextIso: string, now: number = Date.now()): string | null {
  const left = Math.ceil((Date.parse(nextIso) - now) / 1000)
  if (!(left > 0)) return null
  const hours = Math.floor(left / 3600)
  const minutes = Math.floor((left % 3600) / 60)
  const seconds = left % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}
