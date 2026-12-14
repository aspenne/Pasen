import type { HttpContext } from '@adonisjs/core/http'

import Group from '#models/group'
import { LAN_EVENTS } from '#les/les_board'
import { LesService } from '#les/les_service'

/** Road to a LAN (LES, INSALAN), open to everyone like the rest of the site. */
export default class LesController {
  async show({ params, response }: HttpContext) {
    const group = await Group.findByOrFail('slug', params.slug)
    const event = Object.hasOwn(LAN_EVENTS, params.event) ? LAN_EVENTS[params.event] : null
    if (!event) return response.notFound({ message: 'No such event' })
    return response.ok(await new LesService().board(group, event))
  }
}
