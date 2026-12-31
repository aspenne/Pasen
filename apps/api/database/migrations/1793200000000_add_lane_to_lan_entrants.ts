import { BaseSchema } from '@adonisjs/lucid/schema'

/** The lane a LAN player plays, read from their recent ranked games. */
export default class extends BaseSchema {
  protected tableName = 'lan_entrants'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      /** TOP, JUNGLE, MIDDLE, BOTTOM or UTILITY; null when unread or without a ranked game. */
      table.string('lane', 8).nullable()
      /** Games in that lane, out of the games read. */
      table.integer('lane_games').nullable()
      table.integer('lane_sample').nullable()
      /** When the games are next worth reading; null means as soon as possible. */
      table.timestamp('lane_due_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumns('lane', 'lane_games', 'lane_sample', 'lane_due_at')
    })
  }
}
