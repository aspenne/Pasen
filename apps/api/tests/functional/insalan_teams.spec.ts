import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'

import LanEntrant from '#models/lan_entrant'
import RiotAccount from '#models/riot_account'
import { RiotApiError, RiotKeyRejectedError, RiotNotFoundError } from '#riot/errors'
import type { LeagueEntryDto } from '#riot/types'
import { InsalanSyncService } from '#tournament/insalan_sync_service'
import { seedGroup } from '#tests/helpers'

type Team = {
  id: number
  name: string
  validated: boolean
  captain?: string
  players: string[]
  substitutes?: string[]
}

function fakeFetch(teams: Team[]) {
  const body = {
    name: 'Tournoi LoL - Couronne de Bretagne',
    teams: teams.map((t) => ({
      id: t.id,
      name: t.name,
      validated: t.validated,
      captain: t.captain ?? null,
      players: t.players.map((name) => ({ name_in_game: name, payment_status: null })),
      substitutes: (t.substitutes ?? []).map((name) => ({
        name_in_game: name,
        payment_status: null,
      })),
    })),
  }
  return (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch
}

const solo = (tier: string, rank: string, lp: number): LeagueEntryDto =>
  ({
    queueType: 'RANKED_SOLO_5x5',
    tier,
    rank,
    leaguePoints: lp,
    wins: 20,
    losses: 18,
  }) as LeagueEntryDto

/** Riot as a dictionary: Riot ID to puuid, puuid to ranked entries. Counts the calls. */
function fakeRiot(
  accounts: Record<string, string>,
  ranks: Record<string, LeagueEntryDto[] | Error>
) {
  const calls = { account: 0, league: 0 }
  return {
    calls,
    riot: {
      account: {
        byRiotId: async (gameName: string, tagLine: string) => {
          calls.account++
          const puuid = accounts[`${gameName}#${tagLine}`]
          if (!puuid) throw new RiotNotFoundError('account-v1.byRiotId')
          return { puuid, gameName, tagLine }
        },
      },
      league: {
        entriesByPuuid: async (puuid: string) => {
          calls.league++
          const entry = ranks[puuid] ?? []
          if (entry instanceof Error) throw entry
          return entry
        },
      },
    } as any,
  }
}

test.group('INSALAN sync', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('stores every team and player with their Solo/Duo rank', async ({ assert }) => {
    await seedGroup()
    const { riot, calls } = fakeRiot(
      { 'Capitano#AF77': 'p-capitano', 'Unranked#EUW': 'p-unranked' },
      {
        'p-capitano': [
          solo('PLATINUM', 'IV', 91),
          { ...solo('GOLD', 'I', 0), queueType: 'RANKED_FLEX_SR' },
        ],
        'puuid-patate': [solo('DIAMOND', 'II', 40)],
      }
    )
    const report = await new InsalanSyncService(riot, undefined, {
      fetch: fakeFetch([
        {
          id: 1,
          name: 'Affamés',
          validated: false,
          captain: 'Patate#CCC',
          players: ['Capitano #AF77', 'patate#ccc', 'Ghost#EUW'],
        },
        { id: 2, name: 'Team 3', validated: true, players: ['Unranked#EUW', 'NoTag'] },
      ]),
    }).sync()

    assert.deepEqual(report, {
      teams: 2,
      players: 5,
      ranked: 2,
      unranked: 1,
      notFound: 1,
      invalid: 1,
      failed: 0,
      removed: 0,
      rosterRead: true,
    })
    // Patate is tracked already: no account call for him.
    assert.equal(calls.account, 3)

    const rows = await LanEntrant.query().orderBy('id')
    const byId = Object.fromEntries(rows.map((r) => [r.riotId, r]))
    assert.equal(byId['Capitano #AF77'].tier, 'PLATINUM')
    assert.equal(byId['Capitano #AF77'].leaguePoints, 91)
    assert.equal(byId['patate#ccc'].puuid, 'puuid-patate')
    assert.isTrue(byId['patate#ccc'].isCaptain)
    assert.equal(byId['Ghost#EUW'].status, 'not-found')
    assert.equal(byId['Unranked#EUW'].status, 'unranked')
    assert.equal(byId['NoTag'].status, 'invalid')
  })

  test('follows the list: a player who leaves is dropped, a resolved one is not looked up again', async ({
    assert,
  }) => {
    const first = fakeRiot({ 'A#1': 'p-a', 'B#1': 'p-b' }, { 'p-a': [solo('GOLD', 'I', 10)] })
    await new InsalanSyncService(first.riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T', validated: true, players: ['A#1', 'B#1'] }]),
    }).sync()

    const second = fakeRiot({}, { 'p-a': [solo('GOLD', 'I', 60)] })
    const report = await new InsalanSyncService(second.riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T renamed', validated: true, players: ['A#1'] }]),
    }).sync()

    assert.equal(report.removed, 1)
    assert.equal(second.calls.account, 0)
    const rows = await LanEntrant.all()
    assert.lengthOf(rows, 1)
    assert.equal(rows[0].teamName, 'T renamed')
    assert.equal(rows[0].leaguePoints, 60)
  })

  test('looks a player up again when the stored puuid no longer decrypts', async ({ assert }) => {
    await LanEntrant.create({
      tournament: 'insalan',
      teamExternalId: 1,
      teamName: 'T',
      teamValidated: true,
      riotId: 'A#1',
      gameName: 'A',
      tagLine: '1',
      role: 'player',
      isCaptain: false,
      position: 0,
      puuid: 'old',
      status: 'ranked',
    })
    const { riot } = fakeRiot(
      { 'A#1': 'new' },
      {
        old: new RiotApiError(400, 'league-v4.entriesByPuuid', 'Exception decrypting'),
        new: [solo('SILVER', 'I', 5)],
      }
    )
    await new InsalanSyncService(riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T', validated: true, players: ['A#1'] }]),
    }).sync()
    const [row] = await LanEntrant.all()
    assert.equal(row.puuid, 'new')
    assert.equal(row.tier, 'SILVER')
  })

  test('refreshes the stored players when insalan.fr refuses its list', async ({ assert }) => {
    const first = fakeRiot({ 'A#1': 'p-a' }, { 'p-a': [solo('GOLD', 'I', 10)] })
    await new InsalanSyncService(first.riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T', validated: true, players: ['A#1'] }]),
    }).sync()

    const refusals: (typeof fetch)[] = [
      (async () => new Response('Forbidden', { status: 403 })) as typeof fetch,
      (async () => {
        throw new TypeError('fetch failed')
      }) as typeof fetch,
      // An empty list is a glitch, not every team leaving at once.
      fakeFetch([]),
    ]
    for (const [index, fetch] of refusals.entries()) {
      const lp = 60 + index
      const { riot } = fakeRiot({}, { 'p-a': [solo('GOLD', 'I', lp)] })
      const report = await new InsalanSyncService(riot, undefined, { fetch }).sync()

      assert.isFalse(report.rosterRead)
      assert.equal(report.teams, 1)
      assert.equal(report.ranked, 1)
      assert.equal(report.removed, 0)
      const rows = await LanEntrant.all()
      assert.lengthOf(rows, 1)
      assert.equal(rows[0].leaguePoints, lp)
    }
  })

  test('fails when the list is refused and no player is stored', async ({ assert }) => {
    const { riot } = fakeRiot({}, {})
    await assert.rejects(
      () =>
        new InsalanSyncService(riot, undefined, {
          fetch: (async () => new Response('Forbidden', { status: 403 })) as typeof fetch,
        }).sync(),
      /INSALAN answered 403/
    )
  })

  test('never adds a LAN player to the tracked accounts', async ({ assert }) => {
    await seedGroup()
    const before = await RiotAccount.query().orderBy('id')
    const { riot } = fakeRiot({ 'Stranger#EUW': 'p-s' }, { 'p-s': [solo('GOLD', 'I', 10)] })
    await new InsalanSyncService(riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T', validated: true, players: ['Stranger#EUW'] }]),
    }).sync()

    const after = await RiotAccount.query().orderBy('id')
    assert.deepEqual(
      after.map((account) => account.puuid),
      before.map((account) => account.puuid)
    )
    assert.lengthOf(await LanEntrant.all(), 1)
  })

  test('stops at once on a rejected key', async ({ assert }) => {
    const { riot, calls } = fakeRiot(
      { 'A#1': 'p-a', 'B#1': 'p-b' },
      { 'p-a': new RiotKeyRejectedError(403, 'league-v4.entriesByPuuid') }
    )
    await assert.rejects(
      () =>
        new InsalanSyncService(riot, undefined, {
          fetch: fakeFetch([{ id: 1, name: 'T', validated: true, players: ['A#1', 'B#1'] }]),
        }).sync(),
      /rejected the API key/
    )
    assert.equal(calls.league, 1)
  })
})

test.group('INSALAN teams board', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('serves the teams ranked by average elo, members pointed at their profile', async ({
    client,
    assert,
  }) => {
    await seedGroup()
    const { riot } = fakeRiot(
      { 'Strong#1': 'p-strong' },
      { 'p-strong': [solo('MASTER', 'I', 200)], 'puuid-patate': [solo('GOLD', 'II', 50)] }
    )
    await new InsalanSyncService(riot, undefined, {
      fetch: fakeFetch([
        { id: 1, name: 'Ours', validated: false, players: ['Patate#CCC'] },
        { id: 2, name: 'Theirs', validated: true, players: ['Strong#1'] },
      ]),
    }).sync()

    const response = await client.get('/api/groups/arigafion/events/insalan/teams')
    response.assertStatus(200)
    const body = response.body()
    assert.deepEqual(
      body.teams.map((t: any) => [t.place, t.name, t.averagePoints, t.ours]),
      [
        [1, 'Theirs', 3000, false],
        [2, 'Ours', 1450, true],
      ]
    )
    assert.equal(body.teams[1].players[0].memberSlug, 'patate')
    assert.equal(body.tournament.validatedTeams, 1)
  })

  test('404 for a group that does not exist', async ({ client }) => {
    const response = await client.get('/api/groups/nobody/events/insalan/teams')
    response.assertStatus(404)
  })
})
