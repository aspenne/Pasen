import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'

import LanEntrant from '#models/lan_entrant'
import RiotAccount from '#models/riot_account'
import User from '#models/user'
import { RiotApiError, RiotKeyRejectedError, RiotNotFoundError } from '#riot/errors'
import type { LeagueEntryDto } from '#riot/types'
import { queue } from '#queues/main'
import type { RawTournament } from '#tournament/insalan_roster'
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

  test('asks insalan.fr once a day, even refused, while the ranks follow every pass', async ({
    assert,
  }) => {
    const every = { rosterEveryMs: 86_400_000 }
    const start = DateTime.fromISO('2026-12-31T08:00:00Z')
    let asked = 0
    const answer = (inner: typeof fetch) =>
      (async (...args: Parameters<typeof fetch>) => {
        asked++
        return inner(...args)
      }) as typeof fetch
    const pass = async (at: DateTime, lp: number, inner: typeof fetch) => {
      const { riot } = fakeRiot({ 'A#1': 'p-a' }, { 'p-a': [solo('GOLD', 'I', lp)] })
      await new InsalanSyncService(riot, undefined, { fetch: answer(inner) }).sync(at, every)
      const [row] = await LanEntrant.all()
      assert.equal(row.leaguePoints, lp)
      return row
    }
    const list = (name: string) => fakeFetch([{ id: 1, name, validated: true, players: ['A#1'] }])
    const refused = (async () => new Response('Forbidden', { status: 403 })) as typeof fetch

    await pass(start, 10, list('T'))
    assert.equal(asked, 1)

    const hourLater = await pass(start.plus({ hours: 1 }), 20, list('T renamed'))
    assert.equal(asked, 1)
    assert.equal(hourLater.teamName, 'T')

    // A timer firing a little early still counts as the next day.
    await pass(start.plus({ hours: 24 }).minus({ seconds: 5 }), 30, refused)
    assert.equal(asked, 2)
    await pass(start.plus({ hours: 25 }), 40, list('T renamed'))
    assert.equal(asked, 2)

    const nextDay = await pass(start.plus({ hours: 48 }), 50, list('T renamed'))
    assert.equal(asked, 3)
    assert.equal(nextDay.teamName, 'T renamed')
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

test.group('INSALAN list pasted by an admin', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  const URL = '/api/admin/insalan/teams'
  const list = (teams: NonNullable<RawTournament['teams']>, id = 19) => ({
    list: { id, name: 'LoL', teams },
  })
  const team = (id: number, validated: boolean, ...players: string[]) => ({
    id,
    name: `T${id}`,
    validated,
    captain: players[0] ?? null,
    players: players.map((name) => ({ name_in_game: name, payment_status: null })),
    substitutes: [],
    managers: [],
  })
  const admin = () =>
    User.create({ email: 'admin@pasen.test', password: 'a-long-enough-password', role: 'admin' })

  test('replaces the stored teams, keeping the ranks already read', async ({ assert }) => {
    const { riot, calls } = fakeRiot(
      { 'A#1': 'p-a', 'B#1': 'p-b' },
      { 'p-a': [solo('GOLD', 'I', 10)], 'p-b': [solo('GOLD', 'I', 20)] }
    )
    const now = DateTime.fromISO('2026-12-31T08:00:00Z') as DateTime
    await new InsalanSyncService(riot, undefined, {
      fetch: fakeFetch([{ id: 1, name: 'T1', validated: false, players: ['A#1', 'B#1'] }]),
    }).sync(now)
    const before = { ...calls }

    let asked = 0
    const service = new InsalanSyncService(riot, undefined, {
      fetch: (async () => {
        asked++
        return new Response('Forbidden', { status: 403 })
      }) as typeof fetch,
    })
    const later = now.plus({ hours: 30 })
    const report = await service.importList(
      list([team(1, true, 'A#1'), team(2, false, 'C#1')]).list,
      later
    )

    assert.deepEqual(report, { teams: 2, validated: 1, players: 2, added: 1, removed: 1 })
    assert.deepEqual(calls, before)
    const rows = await LanEntrant.query().orderBy('teamExternalId')
    assert.deepEqual(
      rows.map((r) => [r.riotId, r.teamValidated, r.status, r.leaguePoints]),
      [
        ['A#1', true, 'ranked', 10],
        ['C#1', false, 'pending', null],
      ]
    )

    // A pasted list is that day's reading: the next pass only reads ranks.
    await service.sync(later.plus({ minutes: 1 }), { rosterEveryMs: 86_400_000 })
    assert.equal(asked, 0)
  })

  test('stores the pasted list and queues a rank pass', async ({ client, assert, cleanup }) => {
    // The test Redis is its own database: nothing else queues there.
    cleanup(() => queue('backfill').drain())
    await queue('backfill').drain()

    const response = await client
      .post(URL)
      .json(list([team(1, false, 'A#1', 'Rεsh #4796')]))
      .loginAs(await admin())
    response.assertStatus(200)
    assert.deepEqual(response.body(), {
      teams: 1,
      validated: 0,
      players: 2,
      added: 2,
      removed: 0,
      ranksQueued: true,
    })
    assert.equal(await queue('backfill').getWaitingCount(), 1)
  })

  test('is for admins only', async ({ client }) => {
    const response = await client.post(URL).json(list([team(1, true, 'A#1')]))
    response.assertStatus(401)
  })

  test('refuses another tournament, a list without players and anything else', async ({
    client,
    assert,
  }) => {
    const user = await admin()
    for (const body of [
      list([team(1, true, 'A#1')], 18),
      list([team(1, false)]),
      { list: { id: 19 } },
      { list: 'hello' },
    ]) {
      const response = await client.post(URL).json(body).loginAs(user)
      response.assertStatus(422)
    }
    assert.lengthOf(await LanEntrant.all(), 0)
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
