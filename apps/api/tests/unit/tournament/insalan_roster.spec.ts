import { test } from '@japa/runner'

import { parseRiotId, parseRoster, riotIdKey } from '#tournament/insalan_roster'

test.group('parseRiotId', () => {
  test('splits at the last #, dropping the spaces people type around it', ({ assert }) => {
    assert.deepEqual(parseRiotId('Capitano #AF77'), { gameName: 'Capitano', tagLine: 'AF77' })
    assert.deepEqual(parseRiotId('meow meow#lixy'), { gameName: 'meow meow', tagLine: 'lixy' })
    assert.deepEqual(parseRiotId('Rεsh #4796'), { gameName: 'Rεsh', tagLine: '4796' })
  })

  test('refuses a name without a tag', ({ assert }) => {
    assert.isNull(parseRiotId('Faker'))
    assert.isNull(parseRiotId('Faker#'))
    assert.isNull(parseRiotId('#EUW'))
  })

  test('compares Riot IDs without case or spaces', ({ assert }) => {
    assert.equal(riotIdKey('Aspenne', 'Cutie'), riotIdKey('aspenne', 'CUTIE'))
    assert.equal(riotIdKey('LFR DAZE', 'leW'), riotIdKey('LFR Daze', 'LeW'))
  })
})

test.group('parseRoster', () => {
  test("reads the organiser's teams, players and substitutes", ({ assert }) => {
    const roster = parseRoster({
      name: 'Tournoi LoL - Couronne de Bretagne',
      max_team_thresholds: [24],
      current_threshold_index: 0,
      teams: [
        {
          id: 511,
          name: 'MALHONETTES ET AFFAMES',
          validated: false,
          captain: 'meow meow#lixy',
          players: [{ name_in_game: 'Capitano #AF77' }, { name_in_game: 'meow meow#lixy' }],
          substitutes: [{ name_in_game: 'Sub#EUW' }],
        },
        {
          id: 512,
          name: '  ',
          validated: true,
          players: [{ name_in_game: 'NoTag' }, { name_in_game: '' }],
        },
      ],
    })

    assert.equal(roster.maxTeams, 24)
    const [hungry, nameless] = roster.teams
    assert.equal(hungry.name, 'MALHONETTES ET AFFAMES')
    assert.isFalse(hungry.validated)
    assert.deepEqual(
      hungry.players.map((p) => [p.riotId, p.gameName, p.tagLine, p.role, p.isCaptain]),
      [
        ['Capitano #AF77', 'Capitano', 'AF77', 'player', false],
        ['meow meow#lixy', 'meow meow', 'lixy', 'player', true],
        ['Sub#EUW', 'Sub', 'EUW', 'substitute', false],
      ]
    )
    assert.equal(nameless.name, 'Team 512')
    assert.deepEqual(
      nameless.players.map((p) => [p.riotId, p.gameName]),
      [['NoTag', null]]
    )
  })
})
