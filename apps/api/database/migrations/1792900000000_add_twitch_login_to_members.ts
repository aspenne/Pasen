import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * A member's Twitch channel, as the login that ends the URL. Null for someone
 * who does not stream. Only the login is stored: the link is built from it, so
 * what the site points at is always twitch.tv and never a pasted address.
 */
export default class extends BaseSchema {
  protected tableName = 'members'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.string('twitch_login', 25).nullable()
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('twitch_login')
    })
  }
}
