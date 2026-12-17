import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'

import hash from '@adonisjs/core/services/hash'

import Member from '#models/member'
import User from '#models/user'

const signUp = vine.compile(
  vine.object({
    email: vine.string().email().normalizeEmail(),
    // As long as admin:create asks for: an account can be made admin later.
    password: vine.string().minLength(12).maxLength(256),
    fullName: vine.string().trim().minLength(1).maxLength(60).optional(),
  })
)

const passwordChange = vine.compile(
  vine.object({
    currentPassword: vine.string().maxLength(256),
    password: vine.string().minLength(12).maxLength(256),
  })
)

const playerRequest = vine.compile(vine.object({ memberSlug: vine.string().trim().minLength(1) }))

export default class AccountController {
  /**
   * Opens an account and signs it in. It is always a member's: what a member
   * can do is what a visitor can, so an open form gives nothing away, and an
   * admin is only ever made by another admin.
   */
  async store({ request, response, auth }: HttpContext) {
    const { email, password, fullName } = await signUp.validate(request.all())

    if (await User.findBy('email', email)) {
      return response.conflict({ message: 'An account already uses that email.' })
    }

    const user = await User.create({ email, password, fullName: fullName ?? null, role: 'member' })
    await auth.use('web').login(user)

    return response.created({ email: user.email, role: user.role })
  }

  /**
   * Changes the signed-in account's password. The current one is asked for, so
   * a session left open on a shared machine cannot be used to take the account.
   */
  async updatePassword({ request, response, auth }: HttpContext) {
    const user = auth.user!
    const { currentPassword, password } = await passwordChange.validate(request.all())

    if (!(await hash.verify(user.password, currentPassword))) {
      return response.badRequest({ message: 'The current password is wrong.' })
    }

    // The model hashes it on save.
    user.password = password
    await user.save()

    return response.noContent()
  }

  /**
   * Says which player this account is. It only becomes the link once an admin
   * accepts it: anyone can open an account, so a claim alone proves nothing.
   */
  async requestPlayer({ request, response, auth }: HttpContext) {
    const user = auth.user!
    const { memberSlug } = await playerRequest.validate(request.all())

    const member = await Member.findBy('slug', memberSlug)
    if (!member) return response.unprocessableEntity({ message: 'No player with that slug.' })

    if (user.memberId === member.id) {
      return response.conflict({ message: 'Your account is already that player.' })
    }
    const taken = await User.query().where('member_id', member.id).whereNot('id', user.id).first()
    if (taken) {
      return response.conflict({ message: 'Another account is already that player.' })
    }

    user.requestedMemberId = member.id
    await user.save()

    return response.ok({
      requestedMemberSlug: member.slug,
      requestedMemberName: member.displayName,
    })
  }

  /** Takes back a request an admin has not answered yet. */
  async cancelPlayerRequest({ response, auth }: HttpContext) {
    const user = auth.user!
    user.requestedMemberId = null
    await user.save()
    return response.noContent()
  }
}
