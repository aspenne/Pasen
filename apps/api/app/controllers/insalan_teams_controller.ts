import type { HttpContext } from '@adonisjs/core/http'

import Group from '#models/group'
import LanEntrant from '#models/lan_entrant'
import RiotAccount from '#models/riot_account'
import { INSALAN_TOURNAMENT } from '#tournament/insalan_roster'
import { teamsBoard } from '#tournament/insalan_teams_board'

/**
 * Every team registered for INSALAN with its players' Solo/Duo ranks and the
 * overall ranking by average elo. Read from what the worker last stored, so a
 * page view never calls Riot or insalan.fr.
 */
export default class InsalanTeamsController {
  async show({ params, response }: HttpContext) {
    const group = await Group.findByOrFail('slug', params.slug)

    const [rows, accounts] = await Promise.all([
      LanEntrant.query().where('tournament', INSALAN_TOURNAMENT.key),
      RiotAccount.query()
        .whereHas('member', (member) =>
          member.whereHas('groups', (groups) => groups.where('groups.id', group.id))
        )
        .preload('member'),
    ])

    return response.ok(
      teamsBoard(
        rows.map((row) => ({
          teamExternalId: row.teamExternalId,
          teamName: row.teamName,
          teamValidated: row.teamValidated,
          riotId: row.riotId,
          gameName: row.gameName,
          tagLine: row.tagLine,
          role: row.role,
          isCaptain: row.isCaptain,
          position: row.position,
          puuid: row.puuid,
          status: row.status,
          tier: row.tier,
          rank: row.rank,
          leaguePoints: row.leaguePoints,
          wins: row.wins,
          losses: row.losses,
          rankCheckedAt: row.rankCheckedAt?.toJSDate() ?? null,
        })),
        accounts.map((account) => ({
          memberSlug: account.member.slug,
          puuid: account.puuid,
          gameName: account.gameName,
          tagLine: account.tagLine,
        }))
      )
    )
  }
}
