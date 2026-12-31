import { describe, expect, it } from 'vitest'

import type { InsalanPlayer, InsalanTeamsBoard } from '@/lib/api'
import { countdownClock, playersLadder, recordLabel, statusLabel } from '@/lib/insalan'

const player = (riotId: string, points: number | null, extra: Partial<InsalanPlayer> = {}): InsalanPlayer => ({
  riotId,
  role: 'player',
  isCaptain: false,
  status: points === null ? 'unranked' : 'ranked',
  tier: null,
  rank: null,
  leaguePoints: null,
  wins: null,
  losses: null,
  points,
  memberSlug: null,
  lane: null,
  laneGames: null,
  laneSample: null,
  ...extra,
})

const team = (externalId: number, players: InsalanPlayer[], ours = false) =>
  ({ place: null, externalId, name: `T${externalId}`, validated: true, averagePoints: null, rankedPlayers: 0, starters: players.length, ours, players }) as InsalanTeamsBoard['teams'][number]

describe('playersLadder', () => {
  it('puts every player in one ladder, the unranked last in team order', () => {
    const ladder = playersLadder([
      team(1, [player('a', 2400), player('b', null)], true),
      team(2, [player('c', 3100), player('d', null), player('e', 2400, { role: 'substitute' })]),
    ])
    expect(ladder.map((p) => p.riotId)).toEqual(['c', 'a', 'e', 'b', 'd'])
    expect(ladder[1].team).toEqual({ name: 'T1', externalId: 1, ours: true, validated: true })
  })

  it('keeps one role, substitutes included, and leaves out who has none', () => {
    const teams = [
      team(1, [player('a', 2400, { lane: 'MIDDLE' }), player('b', 2900, { lane: 'JUNGLE' })]),
      team(2, [player('c', 3100, { lane: 'MIDDLE', role: 'substitute' }), player('d', 3000)]),
    ]
    expect(playersLadder(teams, 'MIDDLE').map((p) => p.riotId)).toEqual(['c', 'a'])
    expect(playersLadder(teams, 'ALL')).toHaveLength(4)
  })

  it('keeps the players of a team awaiting validation, and says so', () => {
    const ladder = playersLadder([
      team(1, [player('a', 2400)]),
      { ...team(2, [player('b', 3100)]), validated: false },
    ])
    expect(ladder.map((p) => [p.riotId, p.team.validated])).toEqual([
      ['b', false],
      ['a', true],
    ])
  })
})

describe('labels', () => {
  it('says why a player has no rank', () => {
    expect(statusLabel({ status: 'not-found' })).toBe('Riot ID not found on EUW')
    expect(statusLabel({ status: 'invalid' })).toBe('No #TAG on INSALAN')
    expect(statusLabel({ status: 'unranked' })).toBe('Unranked')
  })

  it('gives the win rate and games, or nothing without a record', () => {
    expect(recordLabel({ wins: 29, losses: 21 })).toBe('58% · 50 games')
    expect(recordLabel({ wins: null, losses: null })).toBeNull()
  })
})

describe('countdownClock', () => {
  const next = '2026-12-14T13:00:00.000Z'
  const at = (iso: string) => Date.parse(iso)

  it('counts down in minutes and seconds, with hours past an hour', () => {
    expect(countdownClock(next, at('2026-12-14T12:12:55.000Z'))).toBe('47:05')
    expect(countdownClock(next, at('2026-12-14T12:59:59.400Z'))).toBe('0:01')
    expect(countdownClock(next, at('2026-12-14T11:57:51.000Z'))).toBe('1:02:09')
  })

  it('stops once the refresh is due', () => {
    expect(countdownClock(next, at('2026-12-14T13:00:00.000Z'))).toBeNull()
    expect(countdownClock(next, at('2026-12-14T13:05:00.000Z'))).toBeNull()
  })
})
