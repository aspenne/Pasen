import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'

import Draft from '#models/draft'
import Group from '#models/group'
import { DraftError, DraftService } from '#drafts/draft_service'

const sideInput = vine.compile(vine.object({ side: vine.enum(['blue', 'red'] as const) }))
const tossInput = vine.compile(vine.object({ call: vine.enum(['heads', 'tails'] as const) }))
const hoverInput = vine.compile(vine.object({ championId: vine.number().withoutDecimals().positive().nullable() }))
// No lane: a pick takes the side's next seat, whatever the champion plays.
const actionInput = vine.compile(vine.object({ championId: vine.number().withoutDecimals().positive() }))

/**
 * The draft as everyone sees it, and the captains' moves. A seat token rides in
 * the x-draft-seat header, never in a URL: whoever holds it plays that side.
 */
export default class DraftsController {
  async current({ params, response }: HttpContext) {
    const group = await Group.findByOrFail('slug', params.slug)
    const service = new DraftService()
    const draft = await service.current(group)
    if (!draft) return response.noContent()
    return response.ok(await service.view(draft))
  }

  async index({ params, request, response }: HttpContext) {
    const group = await Group.findByOrFail('slug', params.slug)
    const night = Number(request.input('night'))
    if (!Number.isInteger(night)) return response.ok({ drafts: [] })
    return response.ok({ drafts: await new DraftService().history(group, night) })
  }

  async store(ctx: HttpContext) {
    const group = await Group.findByOrFail('slug', ctx.params.slug)
    return this.#run(ctx, async (service) => ctx.response.created(await service.view(await service.create(group))))
  }

  async takeSeat(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    const { side } = await sideInput.validate(ctx.request.all())
    // The caller of a coin toss proves it with their toss token.
    const tossToken = ctx.request.header('x-draft-toss')
    return this.#run(ctx, async (service) =>
      ctx.response.created({ side, token: await service.takeSeat(draft, side, tossToken) })
    )
  }

  /** A captain calls the coin; the answer holds their token, the view holds how it lands. */
  async toss(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    const { call } = await tossInput.validate(ctx.request.all())
    return this.#run(ctx, async (service) => {
      const token = await service.toss(draft, call)
      return ctx.response.created({ token, draft: await service.view(draft) })
    })
  }

  async cancelToss(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    return this.#run(ctx, async (service) => {
      await service.cancelToss(draft, ctx.request.header('x-draft-toss'))
      return ctx.response.noContent()
    })
  }

  async leaveSeat(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    const { side } = await sideInput.validate({ side: ctx.params.side })
    return this.#run(ctx, async (service) => {
      await service.leaveSeat(draft, side, ctx.request.header('x-draft-seat'))
      return ctx.response.noContent()
    })
  }

  async hover(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    const { championId } = await hoverInput.validate(ctx.request.all())
    return this.#run(ctx, async (service) => {
      await service.hover(draft, ctx.request.header('x-draft-seat'), championId)
      return ctx.response.ok({ hover: championId })
    })
  }

  async act(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    const { championId } = await actionInput.validate(ctx.request.all())
    return this.#run(ctx, async (service) => {
      await service.act(draft, ctx.request.header('x-draft-seat'), championId)
      return ctx.response.created(await service.view(draft))
    })
  }

  /** The captain takes back the pick or ban they just locked. */
  async undo(ctx: HttpContext) {
    const draft = await this.#draft(ctx)
    return this.#run(ctx, async (service) => {
      await service.undoLast(draft, { token: ctx.request.header('x-draft-seat') })
      return ctx.response.ok(await service.view(draft))
    })
  }

  async #draft({ params }: HttpContext): Promise<Draft> {
    const group = await Group.findByOrFail('slug', params.slug)
    return Draft.query().where('group_id', group.id).where('id', params.id).firstOrFail()
  }

  async #run(ctx: HttpContext, work: (service: DraftService) => Promise<unknown>) {
    try {
      return await work(new DraftService())
    } catch (error) {
      if (error instanceof DraftError) return ctx.response.status(error.status).json({ message: error.message })
      throw error
    }
  }
}
