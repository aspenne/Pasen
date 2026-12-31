import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'

import LanEntrant from '#models/lan_entrant'
import { RiotApiError, RiotKeyRejectedError } from '#riot/errors'
import { InsalanLaneService } from '#tournament/insalan_lane_service'

const NOW = DateTime.fromISO('2026-12-31T08:00:00Z') as DateTime

async function entrant(name: string, extra: Partial<LanEntrant> = {}) {
  return LanEntrant.create({
    tournament: 'insalan',
    teamExternalId: 1,
    teamName: 'T',
    teamValidated: true,
    riotId: `${name}#1`,
    gameName: name,
    tagLine: '1',
    role: 'player',
    isCaptain: false,
    position: 0,
    puuid: `p-${name}`,
    status: 'ranked',
    ...extra,
  })
}

/** Match history as a dictionary: match id to who played where. Newest first per player. */
function fakeRiot(
  matches: Record<string, Record<string, string>>,
  failing: Record<string, Error> = {}
) {
  const calls = { ids: 0, match: 0, asked: [] as unknown[] }
  return {
    calls,
    riot: {
      match: {
        idsByPuuid: async (puuid: string, _platform: string, query: unknown) => {
          calls.ids++
          calls.asked.push(query)
          if (failing[puuid]) throw failing[puuid]
          return Object.keys(matches).filter((id) => puuid in matches[id])
        },
        byId: async (id: string) => {
          calls.match++
          return {
            info: {
              participants: Object.entries(matches[id]).map(([puuid, teamPosition]) => ({
                puuid,
                teamPosition,
              })),
            },
          }
        },
      },
    } as any,
  }
}

test.group('INSALAN lanes', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('takes the lane played most, the latest one on a tie', async ({ assert }) => {
    const a = await entrant('a')
    const b = await entrant('b')
    const { riot, calls } = fakeRiot({
      m1: { 'p-a': 'JUNGLE', 'p-b': 'UTILITY' },
      m2: { 'p-a': 'MIDDLE', 'p-b': 'BOTTOM' },
      m3: { 'p-a': 'MIDDLE' },
      // A remake says nothing about a lane.
      m4: { 'p-a': '' },
    })
    await new InsalanLaneService(riot).readDue(NOW)

    await a.refresh()
    await b.refresh()
    assert.deepEqual([a.lane, a.laneGames, a.laneSample], ['MIDDLE', 2, 3])
    assert.deepEqual([b.lane, b.laneGames, b.laneSample], ['UTILITY', 1, 2])
    // A match two entrants shared is read once.
    assert.equal(calls.match, 4)
    assert.deepEqual(calls.asked[0], { count: 30, type: 'ranked' })
  })

  test('leaves no lane to a player without a ranked game, and does not ask again that week', async ({
    assert,
  }) => {
    const a = await entrant('a')
    const { riot, calls } = fakeRiot({})
    const service = new InsalanLaneService(riot)
    await service.readDue(NOW)
    await service.readDue(NOW.plus({ days: 6 }))
    await a.refresh()
    assert.isNull(a.lane)
    assert.equal(calls.ids, 1)

    await service.readDue(NOW.plus({ days: 7, minutes: 1 }))
    assert.equal(calls.ids, 2)
  })

  test('reads a few players per pass, never one without a puuid', async ({ assert }) => {
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) await entrant(name)
    await entrant('ghost', { puuid: null, status: 'not-found' })
    const { riot, calls } = fakeRiot({})
    const service = new InsalanLaneService(riot)
    await service.readDue(NOW)
    assert.equal(calls.ids, 3)
    await service.readDue(NOW)
    assert.equal(calls.ids, 6)
    await service.readDue(NOW)
    assert.equal(calls.ids, 7)
    await service.readDue(NOW)
    assert.equal(calls.ids, 7)
  })

  test('a failed player keeps their lane and is tried again an hour later', async ({ assert }) => {
    const a = await entrant('a', { lane: 'TOP', laneGames: 5, laneSample: 6 })
    const b = await entrant('b')
    const failing = { 'p-a': new RiotApiError(400, 'match-v5.idsByPuuid', 'Exception decrypting') }
    const { riot, calls } = fakeRiot({ m1: { 'p-b': 'BOTTOM' } }, failing)
    const service = new InsalanLaneService(riot)
    await service.readDue(NOW)
    await a.refresh()
    await b.refresh()
    assert.equal(a.lane, 'TOP')
    assert.equal(b.lane, 'BOTTOM')

    await service.readDue(NOW.plus({ minutes: 30 }))
    assert.equal(calls.ids, 2)
    await service.readDue(NOW.plus({ minutes: 61 }))
    assert.equal(calls.ids, 3)
  })

  test('stops at once on a rejected key', async ({ assert }) => {
    await entrant('a')
    await entrant('b')
    const { riot, calls } = fakeRiot({}, { 'p-a': new RiotKeyRejectedError(403, 'x') })
    await assert.rejects(() => new InsalanLaneService(riot).readDue(NOW), /rejected the API key/)
    assert.equal(calls.ids, 1)
  })
})
