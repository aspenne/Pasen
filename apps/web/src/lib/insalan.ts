import type { InsalanPlayer, InsalanTeamsBoard } from '@/lib/api'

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

export type RankedPlayer = InsalanPlayer & { team: Pick<Team, 'name' | 'externalId' | 'ours'> }

/**
 * Every listed player in one ladder, highest rank first; the unranked follow
 * in team order. A substitute counts here: this is about players, not teams.
 */
export function playersLadder(teams: Team[]): RankedPlayer[] {
  const all = teams.flatMap((team) =>
    team.players.map((player) => ({ ...player, team: { name: team.name, externalId: team.externalId, ours: team.ours } }))
  )
  return all
    .map((player, index) => ({ player, index }))
    .sort((a, b) => (b.player.points ?? -1) - (a.player.points ?? -1) || a.index - b.index)
    .map(({ player }) => player)
}
