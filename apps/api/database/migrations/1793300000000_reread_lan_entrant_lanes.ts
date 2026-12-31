import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Lanes are now read from 30 games instead of 10. The players already read
 * would otherwise keep their 10-game lane for a week.
 */
export default class extends BaseSchema {
  async up() {
    this.defer(async (db) => {
      await db.from('lan_entrants').whereNotNull('lane_due_at').update({ lane_due_at: null })
    })
  }

  async down() {}
}
