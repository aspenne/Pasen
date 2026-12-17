import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'

import CustomGame from '#models/custom_game'
import Draft from '#models/draft'
import FearlessNight from '#models/fearless_night'
import User from '#models/user'
import { seedChampions, seedGroup } from '#tests/helpers'

const CREDENTIALS = { email: 'admin@pasen.test', password: 'a-long-enough-password' }
const BASE = '/api/groups/arigafion/drafts'

async function setup() {
  await seedGroup()
  await seedChampions(30)
}

test.group('Drafts', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('starts a draft, and only one at a time', async ({ client, assert }) => {
    await setup()
    assert.equal((await client.get(`${BASE}/current`)).status(), 204)

    const created = await client.post(BASE)
    created.assertStatus(201)
    assert.equal(created.body().current.step, 0)
    assert.equal(created.body().current.side, 'blue')
    assert.equal(created.body().current.kind, 'ban')

    const again = await client.post(BASE)
    again.assertStatus(409)
  })

  test('the first to click takes a seat, and keeps it to themselves', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()

    const blue = await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })
    blue.assertStatus(201)
    assert.isString(blue.body().token)
    const stolen = await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })
    stolen.assertStatus(409)

    const view = (await client.get(`${BASE}/current`)).body()
    assert.deepEqual(view.seats, { blue: true, red: false })
    assert.notInclude(JSON.stringify(view), blue.body().token)

    const left = await client.delete(`${BASE}/${id}/seats/blue`).header('x-draft-seat', blue.body().token)
    left.assertStatus(204)
    assert.deepEqual((await client.get(`${BASE}/current`)).body().seats, { blue: false, red: false })
  })

  test('only the side whose turn it is plays, with its seat', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const blue = (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token
    const red = (await client.post(`${BASE}/${id}/seats`).json({ side: 'red' })).body().token

    const outOfTurn = await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', red).json({ championId: 1 })
    outOfTurn.assertStatus(403)
    const noSeat = await client.post(`${BASE}/${id}/actions`).json({ championId: 1 })
    noSeat.assertStatus(401)

    const hover = await client.put(`${BASE}/${id}/hover`).header('x-draft-seat', blue).json({ championId: 2 })
    hover.assertStatus(200)
    assert.equal((await client.get(`${BASE}/current`)).body().hover, 2)

    const banned = await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', blue).json({ championId: 2 })
    banned.assertStatus(201)
    const view = (await client.get(`${BASE}/current`)).body()
    assert.deepEqual(view.actions[0], { step: 0, side: 'blue', kind: 'ban', championId: 2, role: null })
    assert.isNull(view.hover)
    assert.equal(view.current.side, 'red')

    const twice = await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', red).json({ championId: 2 })
    twice.assertStatus(422)
  })

  test('lets the captain take back what they just locked, until the other side plays', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const blue = (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token
    const red = (await client.post(`${BASE}/${id}/seats`).json({ side: 'red' })).body().token

    await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', blue).json({ championId: 1 })
    // Not red's to take back.
    ;(await client.post(`${BASE}/${id}/undo`).header('x-draft-seat', red)).assertStatus(403)

    const undone = await client.post(`${BASE}/${id}/undo`).header('x-draft-seat', blue)
    undone.assertStatus(200)
    assert.lengthOf(undone.body().actions, 0)
    assert.equal(undone.body().current.side, 'blue')

    // Blue bans again; once red has played, blue's ban is no longer the last move.
    await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', blue).json({ championId: 2 })
    await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', red).json({ championId: 3 })
    ;(await client.post(`${BASE}/${id}/undo`).header('x-draft-seat', blue)).assertStatus(403)
  })

  test('lets the admin take back any last move, even the one that finished the draft', async ({ client, assert }) => {
    await setup()
    const admin = await User.create({ ...CREDENTIALS, role: 'admin' })
    const { id } = (await client.post(BASE)).body()
    const tokens = {
      blue: (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token,
      red: (await client.post(`${BASE}/${id}/seats`).json({ side: 'red' })).body().token,
    }
    for (let champion = 1; champion <= 20; champion++) {
      const { current } = (await client.get(`${BASE}/current`)).body()
      await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', tokens[current.side as 'blue' | 'red']).json({ championId: champion })
    }

    ;(await client.post(`/api/admin/drafts/${id}/undo`)).assertStatus(401)
    const undone = await client.post(`/api/admin/drafts/${id}/undo`).loginAs(admin)
    undone.assertStatus(200)
    assert.lengthOf(undone.body().actions, 19)
    assert.isNull(undone.body().finishedAt)
    assert.equal(undone.body().current.step, 19)
  })

  test('plays a whole draft to the end, picks filling the seats in order', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const tokens = {
      blue: (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token,
      red: (await client.post(`${BASE}/${id}/seats`).json({ side: 'red' })).body().token,
    }
    for (let champion = 1; champion <= 20; champion++) {
      const { current } = (await client.get(`${BASE}/current`)).body()
      const response = await client
        .post(`${BASE}/${id}/actions`)
        .header('x-draft-seat', tokens[current.side as 'blue' | 'red'])
        .json({ championId: champion })
      response.assertStatus(201)
    }
    const view = (await client.get(`${BASE}/current`)).body()
    assert.isNull(view.current)
    assert.isString(view.finishedAt)
    // The first pick goes to the first player, whatever the champion plays.
    const bluePickRoles = view.actions.filter((a: any) => a.side === 'blue' && a.kind === 'pick').map((a: any) => a.role)
    assert.deepEqual(bluePickRoles, ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'])

    // A finished draft makes way for the next one.
    ;(await client.post(BASE)).assertStatus(201)
  })

  test("refuses a champion burned in tonight's fearless night, and lists the night's drafts", async ({ client, assert }) => {
    const { group } = await seedGroup()
    await seedChampions(5)
    const night = await FearlessNight.create({ groupId: group.id, label: null, startedAt: DateTime.now().minus({ hours: 1 }), endedAt: null, excludedCustomIds: [] })
    await CustomGame.create({
      groupId: group.id,
      fingerprint: 'burn-champ1',
      playedAt: DateTime.now().minus({ minutes: 30 }),
      duration: 600,
      gameMode: 'CLASSIC',
      mapName: 'Map11',
      playerCount: 1,
      label: null,
      winnerOverride: null,
      raw: { allPlayers: [{ riotId: 'A#1', championName: 'Champ1', rawChampionName: 'game_character_displayname_Champ1', team: 'ORDER', isBot: false }], events: { Events: [] } },
    })

    const { id } = (await client.post(BASE)).body()
    const blue = (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token
    const view = (await client.get(`${BASE}/current`)).body()
    assert.deepEqual(view.burned, [1])
    assert.equal(view.nightId, night.id)

    const burned = await client.post(`${BASE}/${id}/actions`).header('x-draft-seat', blue).json({ championId: 1 })
    burned.assertStatus(422)

    const history = (await client.get(`${BASE}?night=${night.id}`)).body()
    assert.lengthOf(history.drafts, 1)
  })

  test('the admin frees a seat and cancels a draft', async ({ client, assert }) => {
    await setup()
    const admin = await User.create({ ...CREDENTIALS, role: 'admin' })
    const { id } = (await client.post(BASE)).body()
    await client.post(`${BASE}/${id}/seats`).json({ side: 'red' })

    ;(await client.delete(`/api/admin/drafts/${id}/seats/red`)).assertStatus(401)
    ;(await client.delete(`/api/admin/drafts/${id}/seats/red`).loginAs(admin)).assertStatus(204)
    assert.deepEqual((await client.get(`${BASE}/current`)).body().seats, { blue: false, red: false })

    ;(await client.delete(`/api/admin/drafts/${id}`).loginAs(admin)).assertStatus(204)
    assert.equal((await client.get(`${BASE}/current`)).status(), 204)
  })

  test('two locks at the same moment: one goes through, the other is told someone was quicker', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const blue = (await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).body().token
    const lock = (championId: number) =>
      client.post(`${BASE}/${id}/actions`).header('x-draft-seat', blue).json({ championId })
    const statuses = (await Promise.all([lock(3), lock(4)])).map((r) => r.status()).sort()
    assert.deepEqual(statuses, [201, 409])
    assert.lengthOf((await client.get(`${BASE}/current`)).body().actions, 1)
  })

  test('two people starting a draft at once make one draft, not two', async ({ client, assert }) => {
    await setup()
    const statuses = (await Promise.all([client.post(BASE), client.post(BASE), client.post(BASE)]))
      .map((r) => r.status())
      .sort()
    assert.deepEqual(statuses, [201, 409, 409])
  })

  test('a coin toss: everyone sees the same flip, then the winner sits down first', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()

    const called = await client.post(`${BASE}/${id}/toss`).json({ call: 'heads' })
    called.assertStatus(201)
    const caller = called.body().token as string
    assert.isString(caller)
    const { toss } = (await client.get(`${BASE}/current`)).body()
    assert.equal(toss.call, 'heads')
    assert.include(['heads', 'tails'], toss.result)
    assert.notInclude(JSON.stringify(toss), caller)

    // One call per draft.
    ;(await client.post(`${BASE}/${id}/toss`).json({ call: 'tails' })).assertStatus(409)
    // Nobody sits while the coin is in the air.
    ;(await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).assertStatus(409)

    // The caller wins: only they may sit down first.
    await Draft.query().where('id', id).update({ tossResult: 'heads', tossLandsAt: DateTime.now().minus({ seconds: 1 }) })
    ;(await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).assertStatus(403)
    const winner = await client.post(`${BASE}/${id}/seats`).header('x-draft-toss', caller).json({ side: 'red' })
    winner.assertStatus(201)
    // The other side is then anyone's.
    ;(await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).assertStatus(201)
  })

  test('when the caller loses the toss, the other captain chooses first', async ({ client }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const caller = (await client.post(`${BASE}/${id}/toss`).json({ call: 'heads' })).body().token as string
    await Draft.query().where('id', id).update({ tossResult: 'tails', tossLandsAt: DateTime.now().minus({ seconds: 1 }) })

    ;(await client.post(`${BASE}/${id}/seats`).header('x-draft-toss', caller).json({ side: 'blue' })).assertStatus(403)
    ;(await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).assertStatus(201)
  })

  test('the caller can call the toss off while nobody has sat down', async ({ client, assert }) => {
    await setup()
    const { id } = (await client.post(BASE)).body()
    const caller = (await client.post(`${BASE}/${id}/toss`).json({ call: 'tails' })).body().token as string

    ;(await client.delete(`${BASE}/${id}/toss`)).assertStatus(403)
    ;(await client.delete(`${BASE}/${id}/toss`).header('x-draft-toss', caller)).assertStatus(204)
    assert.isNull((await client.get(`${BASE}/current`)).body().toss)
    ;(await client.post(`${BASE}/${id}/seats`).json({ side: 'blue' })).assertStatus(201)
    // Once a captain sits, the coin can no longer be called.
    ;(await client.post(`${BASE}/${id}/toss`).json({ call: 'heads' })).assertStatus(409)
  })
})
