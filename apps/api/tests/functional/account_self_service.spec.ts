import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'

import User from '#models/user'
import { addMember, seedGroup } from '#tests/helpers'

const ADMIN = { email: 'admin@pasen.test', password: 'a-long-enough-password' }
const MEMBER = { email: 'member@pasen.test', password: 'another-long-password' }
const NEW_PASSWORD = 'a-brand-new-password'

test.group('Account: password change', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('changes the password when the current one is right', async ({ client, assert }) => {
    const user = await User.create({ ...MEMBER, role: 'member' })

    const change = await client
      .put('/api/account/password')
      .json({ currentPassword: MEMBER.password, password: NEW_PASSWORD })
      .loginAs(user)
    change.assertStatus(204)

    const withNew = await client
      .post('/api/admin/session')
      .json({ email: MEMBER.email, password: NEW_PASSWORD })
    withNew.assertStatus(201)
    const withOld = await client.post('/api/admin/session').json(MEMBER)
    assert.notEqual(withOld.status(), 201)
  })

  test('refuses a wrong current password and a short new one', async ({ client }) => {
    const user = await User.create({ ...MEMBER, role: 'member' })

    const wrong = await client
      .put('/api/account/password')
      .json({ currentPassword: 'not-the-password', password: NEW_PASSWORD })
      .loginAs(user)
    wrong.assertStatus(400)

    const short = await client
      .put('/api/account/password')
      .json({ currentPassword: MEMBER.password, password: 'short' })
      .loginAs(user)
    short.assertStatus(422)

    const unchanged = await client.post('/api/admin/session').json(MEMBER)
    unchanged.assertStatus(201)
  })

  test('needs someone signed in', async ({ client }) => {
    const response = await client
      .put('/api/account/password')
      .json({ currentPassword: MEMBER.password, password: NEW_PASSWORD })
    response.assertStatus(401)
  })
})

test.group('Account: player link requests', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('records a request without linking, and shows it in the session', async ({
    client,
    assert,
  }) => {
    await seedGroup()
    const user = await User.create({ ...MEMBER, role: 'member' })

    const request = await client
      .put('/api/account/player-request')
      .json({ memberSlug: 'patate' })
      .loginAs(user)
    request.assertStatus(200)
    assert.deepEqual(request.body(), {
      requestedMemberSlug: 'patate',
      requestedMemberName: 'Patate',
    })

    await user.refresh()
    assert.isNull(user.memberId)

    const session = await client.get('/api/admin/session').loginAs(user)
    assert.include(session.body(), { memberSlug: null, requestedMemberSlug: 'patate' })

    const cancel = await client.delete('/api/account/player-request').loginAs(user)
    cancel.assertStatus(204)
    await user.refresh()
    assert.isNull(user.requestedMemberId)
  })

  test('refuses an unknown player and one another account already is', async ({ client }) => {
    const { member } = await seedGroup()
    await User.create({ ...ADMIN, role: 'admin', memberId: member.id })
    const user = await User.create({ ...MEMBER, role: 'member' })

    const unknown = await client
      .put('/api/account/player-request')
      .json({ memberSlug: 'nobody' })
      .loginAs(user)
    unknown.assertStatus(422)

    const taken = await client
      .put('/api/account/player-request')
      .json({ memberSlug: 'patate' })
      .loginAs(user)
    taken.assertStatus(409)
  })

  test('lets an admin accept a request by linking the player', async ({ client, assert }) => {
    await seedGroup()
    const admin = await User.create({ ...ADMIN, role: 'admin' })
    const user = await User.create({ ...MEMBER, role: 'member' })
    await client.put('/api/account/player-request').json({ memberSlug: 'patate' }).loginAs(user)

    const list = await client.get('/api/admin/users').loginAs(admin)
    const listed = list.body().users.find((row: { email: string }) => row.email === MEMBER.email)
    assert.include(listed, { requestedMemberSlug: 'patate', requestedMemberName: 'Patate' })

    const accept = await client
      .patch(`/api/admin/users/${user.id}`)
      .json({ memberSlug: 'patate' })
      .loginAs(admin)
    accept.assertStatus(200)
    assert.include(accept.body(), { memberSlug: 'patate', requestedMemberSlug: null })
  })

  test('lets an admin decline a request, leaving the link alone', async ({ client, assert }) => {
    const { group: arigafion } = await seedGroup()
    const { member: other } = await addMember(arigafion, 'karbbone', 'puuid-karbbone')
    const admin = await User.create({ ...ADMIN, role: 'admin' })
    const user = await User.create({ ...MEMBER, role: 'member', memberId: other.id })
    await client.put('/api/account/player-request').json({ memberSlug: 'patate' }).loginAs(user)

    const decline = await client
      .patch(`/api/admin/users/${user.id}`)
      .json({ declineRequest: true })
      .loginAs(admin)
    decline.assertStatus(200)
    assert.include(decline.body(), { memberSlug: 'karbbone', requestedMemberSlug: null })
  })

  test('keeps a member from accepting their own request', async ({ client }) => {
    await seedGroup()
    const user = await User.create({ ...MEMBER, role: 'member' })
    await client.put('/api/account/player-request').json({ memberSlug: 'patate' }).loginAs(user)

    const self = await client
      .patch(`/api/admin/users/${user.id}`)
      .json({ memberSlug: 'patate' })
      .loginAs(user)
    self.assertStatus(403)
  })
})
