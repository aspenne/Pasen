import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * The players registered for a LAN tournament, as its organiser lists them,
 * with the Solo/Duo rank Pasen last read for each. Not group members: most
 * are strangers, so they get none of a member's history, only their rank.
 *
 * One row per Riot ID per team, rewritten from the organiser's list on every
 * sync; the puuid survives between syncs so a player is resolved only once.
 */
export default class extends BaseSchema {
  protected tableName = 'lan_entrants'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id')
      table.string('tournament', 32).notNullable()
      table.integer('team_external_id').notNullable()
      table.string('team_name').notNullable()
      table.boolean('team_validated').notNullable().defaultTo(false)
      /** The Riot ID exactly as the organiser lists it, for display and matching. */
      table.string('riot_id').notNullable()
      table.string('game_name').nullable()
      table.string('tag_line').nullable()
      table.string('role', 16).notNullable()
      table.boolean('is_captain').notNullable().defaultTo(false)
      table.integer('position').notNullable().defaultTo(0)
      table.string('puuid').nullable()
      /** 'ranked', 'unranked', 'not-found' (no such Riot ID) or 'invalid' (no #TAG). */
      table.string('status', 16).notNullable().defaultTo('pending')
      table.string('tier', 16).nullable()
      table.string('rank', 4).nullable()
      table.integer('league_points').nullable()
      table.integer('wins').nullable()
      table.integer('losses').nullable()
      table.timestamp('rank_checked_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true })
      table.timestamp('updated_at', { useTz: true })

      table.unique(['tournament', 'team_external_id', 'riot_id'])
      table.index(['tournament'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
