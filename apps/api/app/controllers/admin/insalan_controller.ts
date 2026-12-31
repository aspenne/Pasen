import type { HttpContext } from '@adonisjs/core/http'
import logger from '@adonisjs/core/services/logger'
import vine from '@vinejs/vine'

import { enqueueInsalanSync } from '#queues/main'
import { riot } from '#riot/service'
import { INSALAN_TOURNAMENT } from '#tournament/insalan_roster'
import { InsalanSyncService } from '#tournament/insalan_sync_service'

const players = () =>
  vine
    .array(vine.object({ name_in_game: vine.string().maxLength(255).nullable().optional() }))
    .maxLength(50)
    .nullable()
    .optional()

/** The organiser's own document, reduced to what Pasen reads from it. */
const teamList = vine.compile(
  vine.object({
    list: vine.object({
      id: vine.number().in([INSALAN_TOURNAMENT.id]),
      name: vine.string().nullable().optional(),
      teams: vine
        .array(
          vine.object({
            id: vine.number().withoutDecimals().positive(),
            name: vine.string().maxLength(255).nullable().optional(),
            validated: vine.boolean().nullable().optional(),
            captain: vine.string().nullable().optional(),
            players: players(),
            substitutes: players(),
          })
        )
        .maxLength(500),
    }),
  })
)

/**
 * INSALAN's team list, pasted by an admin: insalan.fr refuses the server, not
 * a person opening the page. The ranks are left to the worker, since reading
 * them is a Riot call per player.
 */
export default class InsalanController {
  async store({ request, response }: HttpContext) {
    const { list } = await teamList.validate(request.all())
    const listed = list.teams.some((team) =>
      [...(team.players ?? []), ...(team.substitutes ?? [])].some((p) => p.name_in_game?.trim())
    )
    // Taken at its word, an empty list would delete every stored player.
    if (!listed) {
      return response.unprocessableEntity({ message: 'That list has no player in it.' })
    }

    const report = await new InsalanSyncService(riot(), logger).importList(list)

    let ranksQueued = true
    try {
      await enqueueInsalanSync()
    } catch (error) {
      // The teams are stored; their ranks come with the next hourly pass.
      ranksQueued = false
      logger.warn({ err: (error as Error).message }, 'insalan rank pass not queued')
    }
    return response.ok({ ...report, ranksQueued })
  }
}
