import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The coin toss before a draft: one captain calls it, the server flips, and
 * the winner picks a side first. The caller is known by a token, like a seat.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('drafts', (table) => {
      table.string('toss_call', 5).nullable()
      table.string('toss_result', 5).nullable()
      table.string('toss_caller', 64).nullable()
      table.timestamp('toss_lands_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.alterTable('drafts', (table) => {
      table.dropColumn('toss_call')
      table.dropColumn('toss_result')
      table.dropColumn('toss_caller')
      table.dropColumn('toss_lands_at')
    })
  }
}
