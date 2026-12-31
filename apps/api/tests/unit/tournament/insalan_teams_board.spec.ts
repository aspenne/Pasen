import { test } from '@japa/runner'

import { teamsBoard, type EntrantRow } from '#tournament/insalan_teams_board'

let position = 0
function row(
  team: number,
  riotId: string,
  tier: string | null,
  rank: string | null,
  lp: number,
  extra: Partial<EntrantRow> = {}
): EntrantRow {
  const [gameName, tagLine] = riotId.split('#')
  return {
    teamExternalId: team,
    teamName: `Team ${team}`,
    teamValidated: true,
    riotId,
    gameName,
    tagLine,
    role: 'player',
    isCaptain: false,
    position: position++,
    puuid: `puuid-${riotId}`,
    status: tier ? 'ranked' : 'unranked',
    tier,
    rank,
    leaguePoints: tier ? lp : null,
    wins: 10,
    losses: 10,
    rankCheckedAt: new Date('2026-12-14T10:00:00Z'),
    lane: null,
    laneGames: null,
    laneSample: null,
    ...extra,
  }
}

test.group('teamsBoard', () => {
  test('says which lane a player plays, and in how many of the games read', ({ assert }) => {
    const board = teamsBoard(
      [row(1, 'a#1', 'GOLD', 'I', 0, { lane: 'MIDDLE', laneGames: 7, laneSample: 10 })],
      []
    )
    const [player] = board.teams[0].players
    assert.deepEqual([player.lane, player.laneGames, player.laneSample], ['MIDDLE', 7, 10])
  })

  test('averages the ranked starters and ranks the teams by it', ({ assert }) => {
    const board = teamsBoard(
      [
        // Team 1: Diamond IV 0 (2400) and Diamond II 0 (2600), an unranked starter, and a Master sub that does not count.
        row(1, 'a#1', 'DIAMOND', 'IV', 0),
        row(1, 'b#1', 'DIAMOND', 'II', 0),
        row(1, 'c#1', null, null, 0),
        row(1, 'sub#1', 'MASTER', 'I', 500, { role: 'substitute' }),
        // Team 2: Master 100 (2900) alone.
        row(2, 'd#2', 'MASTER', 'I', 100),
        // Team 3: nobody ranked.
        row(3, 'e#3', null, null, 0),
      ],
      []
    )

    assert.deepEqual(
      board.teams.map((t) => [t.place, t.externalId, t.averagePoints, t.rankedPlayers, t.starters]),
      [
        [1, 2, 2900, 1, 1],
        [2, 1, 2500, 2, 3],
        [null, 3, null, 0, 1],
      ]
    )
    // Starters by rank first, then the substitute.
    assert.deepEqual(
      board.teams[1].players.map((p) => p.riotId),
      ['b#1', 'a#1', 'c#1', 'sub#1']
    )
    assert.equal(board.tournament.teams, 3)
    assert.equal(board.tournament.players, 6)
    assert.equal(board.tournament.checkedAt, '2026-12-14T10:00:00.000Z')
  })

  test('points a group member at their profile, by puuid or by Riot ID, and marks the team as ours', ({
    assert,
  }) => {
    const board = teamsBoard(
      [
        row(1, 'Aspenne#Cutie', 'DIAMOND', 'IV', 30, { puuid: null }),
        row(1, 'Nay#0155', 'MASTER', 'I', 300, { puuid: 'puuid-nay' }),
        row(2, 'Stranger#EUW', 'GOLD', 'I', 0),
      ],
      [
        {
          memberSlug: '3c-patate-chaude',
          puuid: 'puuid-aspenne',
          gameName: 'Aspenne',
          tagLine: 'CUTIE',
        },
        { memberSlug: 'nay', puuid: 'puuid-nay', gameName: 'Renamed', tagLine: '0155' },
      ]
    )
    const ours = board.teams.find((t) => t.externalId === 1)!
    assert.isTrue(ours.ours)
    assert.sameMembers(
      ours.players.map((p) => p.memberSlug),
      ['3c-patate-chaude', 'nay']
    )
    assert.isFalse(board.teams.find((t) => t.externalId === 2)!.ours)
  })

  test('validated teams first among equals, and an empty board before the first sync', ({
    assert,
  }) => {
    assert.isNull(teamsBoard([], []).tournament.checkedAt)
    const board = teamsBoard(
      [
        row(1, 'x#1', null, null, 0, { teamValidated: false, teamName: 'A' }),
        row(2, 'y#2', null, null, 0, { teamName: 'B' }),
      ],
      []
    )
    assert.deepEqual(
      board.teams.map((t) => t.name),
      ['B', 'A']
    )
    assert.equal(board.tournament.validatedTeams, 1)
  })

  test("gives the next refresh: the scheduler's own, else an hour after the last read", ({
    assert,
  }) => {
    const rows = [row(1, 'a#1', 'GOLD', 'I', 0)]
    assert.equal(teamsBoard(rows, []).tournament.nextCheckAt, '2026-12-14T11:00:00.000Z')
    assert.equal(
      teamsBoard(rows, [], new Date('2026-12-14T10:20:00Z')).tournament.nextCheckAt,
      '2026-12-14T10:20:00.000Z'
    )
    assert.isNull(teamsBoard([], []).tournament.nextCheckAt)
  })
})
