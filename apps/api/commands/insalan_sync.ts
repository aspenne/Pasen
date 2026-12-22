import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import logger from '@adonisjs/core/services/logger'

import { riot } from '#riot/service'
import { InsalanSyncService } from '#tournament/insalan_sync_service'

/** Runs the INSALAN team and rank sync now, rather than at the worker's next pass. */
export default class InsalanSync extends BaseCommand {
  static commandName = 'insalan:sync'
  static description = "Read INSALAN's team list and every listed player's Solo/Duo rank"

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const report = await new InsalanSyncService(riot(), logger).sync()
    if (!report.rosterRead) {
      this.logger.warning('insalan.fr gave no team list: refreshed the players already stored')
    }
    this.logger.success(
      `${report.teams} teams, ${report.players} players: ${report.ranked} ranked, ${report.unranked} unranked, ` +
        `${report.notFound} not found, ${report.invalid} without a #TAG, ${report.failed} failed` +
        (report.removed ? `, ${report.removed} gone from the list` : '')
    )
  }
}
