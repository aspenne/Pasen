import { BaseModel, column } from '@adonisjs/lucid/orm'
import { DateTime } from 'luxon'

export type LanEntrantRole = 'player' | 'substitute'
export type LanEntrantStatus = 'pending' | 'ranked' | 'unranked' | 'not-found' | 'invalid'

/** A player registered for a LAN tournament, with the Solo/Duo rank last read. */
export default class LanEntrant extends BaseModel {
  static table = 'lan_entrants'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare tournament: string

  @column()
  declare teamExternalId: number

  @column()
  declare teamName: string

  @column()
  declare teamValidated: boolean

  @column()
  declare riotId: string

  @column()
  declare gameName: string | null

  @column()
  declare tagLine: string | null

  @column()
  declare role: LanEntrantRole

  @column()
  declare isCaptain: boolean

  @column()
  declare position: number

  @column()
  declare puuid: string | null

  @column()
  declare status: LanEntrantStatus

  @column()
  declare tier: string | null

  @column()
  declare rank: string | null

  @column()
  declare leaguePoints: number | null

  @column()
  declare wins: number | null

  @column()
  declare losses: number | null

  @column.dateTime()
  declare rankCheckedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
