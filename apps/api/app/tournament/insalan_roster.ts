/**
 * INSALAN's League of Legends tournament, as its organiser publishes it.
 *
 * insalan.fr is a single-page app over a public JSON API; the teams page reads
 * this one document, so Pasen reads it too instead of scraping the HTML.
 */
export const INSALAN_TOURNAMENT = {
  key: 'insalan',
  id: 19,
  api: 'https://api.insalan.fr/v1/tournament/tournament/19/full/',
  page: 'https://insalan.fr/tournament/19/teams',
} as const

/**
 * How often the worker re-reads the ranks from Riot. A couple of hundred
 * players at one league call each is a fraction of an hour's Riot budget.
 */
export const INSALAN_SYNC_EVERY_MS = 3_600_000

/** How often the worker asks insalan.fr for its team list: once a day is enough, and polite. */
export const INSALAN_ROSTER_EVERY_MS = 86_400_000

/** The parts of the organiser's document Pasen uses. Everything else is ignored. */
type RawPlayer = { name_in_game?: string | null }
type RawTeam = {
  id: number
  name?: string | null
  validated?: boolean | null
  captain?: string | null
  players?: RawPlayer[] | null
  substitutes?: RawPlayer[] | null
}
export type RawTournament = {
  name?: string | null
  teams?: RawTeam[] | null
  max_team_thresholds?: number[] | null
  current_threshold_index?: number | null
}

export type RosterPlayer = {
  /** As listed, trimmed: what the page shows. */
  riotId: string
  /** Null when the listed name has no #TAG and cannot be looked up. */
  gameName: string | null
  tagLine: string | null
  role: 'player' | 'substitute'
  isCaptain: boolean
  position: number
}

export type RosterTeam = {
  externalId: number
  name: string
  validated: boolean
  players: RosterPlayer[]
}

export type Roster = { name: string; maxTeams: number | null; teams: RosterTeam[] }

/**
 * Splits a Riot ID typed by a player into its name and tag. People type spaces
 * around the # ("Capitano #AF77"); Riot ignores them, so they are dropped.
 * The tag is the part after the last #, since a name cannot contain one.
 */
export function parseRiotId(raw: string): { gameName: string; tagLine: string } | null {
  const at = raw.lastIndexOf('#')
  if (at === -1) return null
  const gameName = raw.slice(0, at).trim()
  const tagLine = raw.slice(at + 1).trim()
  if (!gameName || !tagLine) return null
  return { gameName, tagLine }
}

/** Riot IDs compare without case or spaces, the way Riot itself matches them. */
export const riotIdKey = (gameName: string, tagLine: string) =>
  `${gameName}#${tagLine}`.replace(/\s+/g, '').toLowerCase()

export function parseRoster(raw: RawTournament): Roster {
  const thresholds = raw.max_team_thresholds ?? []
  const maxTeams = thresholds[raw.current_threshold_index ?? 0] ?? thresholds.at(-1) ?? null

  const teams = (raw.teams ?? []).map((team): RosterTeam => {
    const captain = team.captain ? parseRiotId(team.captain) : null
    const captainKey = captain ? riotIdKey(captain.gameName, captain.tagLine) : null
    const seen = new Set<string>()
    const players: RosterPlayer[] = []

    const add = (list: RawPlayer[] | null | undefined, role: RosterPlayer['role']) => {
      for (const entry of list ?? []) {
        const riotId = (entry.name_in_game ?? '').trim()
        if (!riotId || seen.has(riotId)) continue
        seen.add(riotId)
        const parsed = parseRiotId(riotId)
        players.push({
          riotId,
          gameName: parsed?.gameName ?? null,
          tagLine: parsed?.tagLine ?? null,
          role,
          isCaptain: parsed !== null && captainKey === riotIdKey(parsed.gameName, parsed.tagLine),
          position: players.length,
        })
      }
    }
    add(team.players, 'player')
    add(team.substitutes, 'substitute')

    return {
      externalId: team.id,
      name: (team.name ?? '').trim() || `Team ${team.id}`,
      validated: team.validated === true,
      players,
    }
  })

  return { name: (raw.name ?? '').trim() || 'INSALAN', maxTeams, teams }
}
