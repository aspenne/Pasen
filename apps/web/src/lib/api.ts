import type { QueueGroup, QueueScope, DraftRole } from '@pasen/shared'

/*
 * Empty in production: the site and the API share one origin behind the reverse
 * proxy, so requests go out relative. That removes CORS entirely and keeps the
 * admin session cookie first-party. In development the two run on separate
 * ports, hence the fallback.
 */
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3333'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/**
 * Every call carries credentials because the admin session is cookie-based, and
 * surfaces a non-2xx as a thrown ApiError so TanStack Query treats it as a
 * failure instead of caching an error body as data.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  })

  if (!response.ok) {
    const body = await response.text()
    throw new ApiError(response.status, body || response.statusText)
  }

  // 204 and friends carry no body; calling .json() on them throws.
  if (response.status === 204 || response.headers.get('content-length') === '0') {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export type HealthResponse = {
  status: 'ok' | 'degraded'
  checks: { database: { ok: boolean }; redis: { ok: boolean } }
}

/**
 * Riot publishes no decay countdown, so this is derived from the games we hold.
 * Null for every tier that does not decay - Emerald and below.
 */
export type DecayStatus = {
  daysLeft: number
  cap: number
  lpPerDay: number
  /** False while the history is too short for the number to mean much. */
  confident: boolean
  /** Riot's own flag. When it is set, the standing is already losing LP. */
  inactive: boolean
}

export type MemberRank = {
  queueType: string
  tier: string | null
  rank: string | null
  leaguePoints: number
  wins: number
  losses: number
  decay: DecayStatus | null
}

/**
 * A captured custom game, as the page draws it. Built from the agent's Live
 * Client capture, which has no match id, no champion ids and no winning team -
 * all three are reconstructed server-side.
 */
export type CustomSide = 'ORDER' | 'CHAOS'

export type CustomPlayer = {
  riotId: string
  name: string
  isBot: boolean
  memberSlug: string | null
  displayName: string | null
  championId: number
  championName: string
  position: string | null
  level: number
  kills: number
  deaths: number
  assists: number
  cs: number
  wardScore: number
  items: number[]
  perks: unknown
  summonerSpells: [number, number]
  bestMultikill: number
}

export type CustomTeam = {
  side: CustomSide
  /** Null when the capture ended without a GameEnd event. */
  won: boolean | null
  kills: number
  objectives: {
    turrets: number
    inhibitors: number
    dragons: number
    grubs: number
    heralds: number
    barons: number
  }
  players: CustomPlayer[]
}

export type CustomGame = {
  id: number
  label: string | null
  playedAt: string
  duration: number
  gameMode: string
  mapName: string | null
  capturedBy: string | null
  resultKnown: boolean
  /** Where the result came from: the capture, a decision by hand, or nowhere. */
  resultSource: 'capture' | 'manual' | null
  againstBots: boolean
  firstBlood: string | null
  teams: CustomTeam[]
}

/** One line of the customs leaderboard: a member, or a friend keyed by Riot ID. */
export type CustomStanding = {
  key: string
  memberSlug: string | null
  name: string
  wins: number
  losses: number
  games: number
  winRate: number
}

export type CustomStandings = {
  standings: CustomStanding[]
  counted: number
  skipped: { againstBots: number; unknownResult: number }
}

/** A member, or a friend keyed by Riot ID - the same identity every customs table uses. */
export type CustomIdentity = { key: string; memberSlug: string | null; name: string }

export type CustomPlayerLine = CustomIdentity & {
  games: number
  kills: number
  deaths: number
  assists: number
  kda: number
  killsPerGame: number
  deathsPerGame: number
  assistsPerGame: number
  csPerMinute: number
  visionPerGame: number
  firstBloods: number
  bestMultikill: number
}

export type CustomRecordLine = CustomIdentity & {
  kind: 'kills' | 'assists' | 'deaths' | 'cs'
  value: number
  championId: number
  championName: string
  gameId: number
  gameLabel: string | null
}

export type CustomDashboard = {
  counted: number
  resolved: number
  overview: { kills: number; averageDuration: number; blueWins: number; redWins: number }
  players: CustomPlayerLine[]
  records: CustomRecordLine[]
  champions: {
    championId: number
    championName: string
    games: number
    winRate: number | null
    players: number
  }[]
  duos: { a: CustomIdentity; b: CustomIdentity; games: number; wins: number; winRate: number }[]
}

/** A PC paired to send captured customs. The token itself is never in this. */
export type CaptureDevice = {
  id: number
  name: string
  createdAt: string
  lastUsedAt: string | null
  revokedAt: string | null
}

/** A custom game captured by the agent, as the admin list shows it. */
export type CustomGameSummary = {
  id: number
  label: string | null
  playedAt: string
  duration: number
  gameMode: string
  mapName: string | null
  playerCount: number
  /** False when the capture ended before the game did and nobody decided since. */
  resultKnown: boolean
  resultSource: 'capture' | 'manual' | null
  winner: CustomSide | null
  againstBots: boolean
}

export type MemberAccount = {
  riotId: string
  platform: string
  profileIconId: number | null
  summonerLevel: number | null
  backfillState: 'pending' | 'running' | 'done' | 'failed'
  syncedFrom: string | null
}

export type GroupMember = {
  slug: string
  displayName: string
  accentColor: string | null
  accounts: MemberAccount[]
  ranks: MemberRank[]
  /** Riot's Arena God progress: different champions placed first with. Null until known. */
  arenaGod: number | null
  totals: {
    games: number
    wins: number
    winRate: number
    championsPlayed: number
    /** Arena only: Riot counts a podium as a win, so these are the games taken. */
    firstPlaces: number
  }
}

export type GroupOverview = {
  slug: string
  name: string
  timezone: string
  members: GroupMember[]
}

export type FeedMember = {
  memberSlug: string
  displayName: string
  accentColor: string | null
  riotId: string
  championId: number
  championName: string
  teamPosition: string | null
  teamId: number
  win: boolean
  kills: number
  deaths: number
  assists: number
  cs: number
  visionScore: number
  goldEarned: number
  items: number[]
  /** Raw perk selections; the UI reads the keystone and the secondary tree. */
  perks: unknown
  summonerSpells: [number, number]
  subteamPlacement: number | null
}

export type FeedMatch = {
  matchId: string
  queueId: number
  queueGroup: QueueGroup
  gameMode: string
  gameCreation: string
  gameDuration: number
  /**
   * Ended by the early vote after a leaver: neither a win nor a loss. Optional
   * like every field added later, for an API older than it.
   */
  remake?: boolean
  members: FeedMember[]
}

export type DailyFeed = {
  date: string
  timezone: string
  totals: {
    games: number
    memberGames: number
    /** Participations in remakes, left out of wins, losses and the rate. */
    remakes?: number
    wins: number
    losses: number
    winRate: number
    championsPlayed: number
  }
  matches: FeedMatch[]
  /**
   * LP won or lost that day by member slug, measured from the standings, so a
   * refunded loss costs nothing. Null for a scope without LP; missing from an
   * API older than the field.
   */
  lp?: Record<string, number> | null
}

export type LiveRank = {
  tier: string
  rank: string | null
  leaguePoints: number
  wins: number
  losses: number
}

export type LiveParticipant = {
  /** Null for a player Riot declines to identify in spectator data. */
  puuid: string | null
  teamId: number
  championId: number
  spell1Id: number
  spell2Id: number
  riotId: string | null
  tracked: boolean
  memberSlug: string | null
  displayName: string | null
  rank: LiveRank | null
}

export type LiveGame = {
  gameId: number
  platform: string
  queueId: number
  gameMode: string
  startedAt: string
  lengthSeconds: number
  participants: LiveParticipant[]
}

export type MatchDetailPlayer = {
  puuid: string
  riotId: string | null
  championId: number
  championName: string
  teamPosition: string | null
  win: boolean
  kills: number
  deaths: number
  assists: number
  cs: number
  goldEarned: number
  damageDealt: number
  visionScore: number
  champLevel: number
  items: number[]
  /** Raw perk selections; the UI reads the keystone and the secondary tree. */
  perks: unknown
  summonerSpells: [number, number]
  memberSlug: string | null
  displayName: string | null
  accentColor: string | null
}

export type MatchDetailSide = {
  id: number
  win: boolean
  placement: number | null
  kills: number
  goldEarned: number
  players: MatchDetailPlayer[]
}

export type MatchDetail = {
  matchId: string
  queueId: number
  queueGroup: QueueGroup
  gameMode: string
  gameCreation: string
  gameDuration: number
  /** Ended by the early vote after a leaver: no side won or lost it. */
  remake?: boolean
  sides: MatchDetailSide[]
}

export type ChampionPoolEntry = {
  championId: number
  championName: string
  games: number
  wins: number
  winRate: number
  kda: number
  csPerMinute: number
  lastPlayedAt: string
}

export type ChampionPool = {
  played: number
  available: number
  entries: ChampionPoolEntry[]
}

export type MatchHistoryEntry = {
  matchId: string
  queueGroup: QueueGroup
  queueId: number
  gameMode: string
  gameCreation: string
  gameDuration: number
  /** Ended by the early vote after a leaver: `win` says nothing then. */
  remake?: boolean
  riotId: string
  championId: number
  championName: string
  teamPosition: string | null
  win: boolean
  kills: number
  deaths: number
  assists: number
  cs: number
  visionScore: number
  items: number[]
  subteamPlacement: number | null
}

export type MatchHistory = { entries: MatchHistoryEntry[]; nextCursor: string | null }

export type MemberProfile = {
  slug: string
  displayName: string
  avatarUrl: string | null
  accentColor: string | null
  accounts: (MemberAccount & { lastSyncedAt: string | null })[]
}

export type DuoPair = {
  a: string
  b: string
  games: number
  wins: number
  winRate: number
  soloWinRateA: number
  soloWinRateB: number
}

export type DuoStats = {
  pairs: DuoPair[]
  against: { a: string; b: string; games: number }[]
}

export type MemberTotals = {
  memberSlug: string
  displayName: string
  games: number
  wins: number
  winRate: number
  kills: number
  deaths: number
  assists: number
  kda: number
  csPerMinute: number
  visionPerGame: number
  deathsPerGame: number
  pentaKills: number
  lateNightGames: number
  championsPlayed: number
  /** Arena only: Riot counts a podium as a win, so these are the games taken. */
  firstPlaces: number
}

export type Board = {
  key: string
  label: string
  unit: string
  entries: { memberSlug: string; displayName: string; value: number }[]
}

export type Title = {
  key: string
  label: string
  description: string
  memberSlug: string
  displayName: string
  detail: string
}

export type Leaderboards = {
  period: 'week' | 'month' | 'all'
  from: string | null
  to: string
  minimumGames: number
  totals: MemberTotals[]
  boards: Board[]
  titles: Title[]
}

export type GroupChampion = {
  championId: number
  championName: string
  games: number
  wins: number
  winRate: number
  players: { memberSlug: string; displayName: string; games: number }[]
}

export type GroupChampionPool = {
  played: number
  available: number
  champions: GroupChampion[]
  untouched: { championId: number; championName: string }[]
}

export type ActivityDay = {
  date: string
  games: number
  memberGames: number
  wins: number
}

export type LpPoint = {
  capturedAt: string
  tier: string | null
  rank: string | null
  leaguePoints: number
  wins: number
  losses: number
}

export type LadderStanding = {
  /** Null for anyone below Master, where Riot publishes no order. */
  position: number | null
  apexPopulation?: number
  platform?: string
}

export type SiteStatus = {
  ingestion: {
    paused: boolean
    reason: 'key-rejected' | 'key-missing' | null
    since: string | null
  }
  lastMatchAt: string | null
}

export type ProfileCardStats = {
  mainRole: string | null
  roleShare: number | null
  hoursPlayed: number
  killParticipation: number | null
  bestStreak: number
  bestMultikill: { kind: 'penta' | 'quadra' | 'triple' | 'double'; count: number } | null
  bestChampion: { championName: string; games: number; winRate: number } | null
}

export type InsalanImportReport = {
  teams: number
  validated: number
  players: number
  added: number
  removed: number
  /** False when the worker could not be asked: the ranks then come with its hourly pass. */
  ranksQueued: boolean
}

export type UserRole = 'member' | 'admin'

/** Who is signed in, if anyone, and what they may do. */
export type Session = {
  authenticated: boolean
  email: string | null
  fullName: string | null
  role: UserRole | null
  /** What every admin control checks: a member is signed in but sees none. */
  admin: boolean
  memberSlug: string | null
  memberName: string | null
  /** The player this account asked to be, until an admin accepts or declines it. */
  requestedMemberSlug: string | null
  requestedMemberName: string | null
}

export type AdminUser = {
  id: number
  email: string
  fullName: string | null
  role: UserRole
  memberSlug: string | null
  memberName: string | null
  requestedMemberSlug: string | null
  requestedMemberName: string | null
  createdAt: string
}

export type UserPatch = { role?: UserRole; memberSlug?: string | null; declineRequest?: boolean }

export type AdminAccount = {
  id: number
  riotId: string
  platform: string
  memberSlug: string
  displayName: string
  summonerLevel: number | null
  backfillState: 'pending' | 'running' | 'done' | 'failed'
  backfillError: string | null
  syncedFrom: string | null
  syncedTo: string | null
  lastSyncedAt: string | null
  /** Riot IDs the account used to go by: found by the daily check, or added by hand. */
  aliases: { id: number; riotId: string; source: 'riot' | 'manual' }[]
  /** The account the member is named after across the site. */
  isMain: boolean
}

export type AdminStatus = {
  riotKey: {
    hasKey: boolean
    source: 'database' | 'env' | 'none'
    invalidSince: string | null
    fingerprint: string | null
  }
  budget: { windowSeconds: number; limit: number; used: number }[]
  accounts: AdminAccount[]
}

export type StaticData = {
  version: string | null
  /** `positions`: the lanes a champion is played in, for the role filters. */
  champions: Record<string, { slug: string; name: string; title: string; tags: string[]; positions?: string[] }>
  summonerSpells: Record<string, { slug: string; name: string }>
  queues: Record<string, { description: string | null; map: string | null }>
  /** Styles and runes together, keyed by the id a match payload uses. */
  runes: Record<string, { kind: 'style' | 'perk'; name: string; image: string; description?: string | null }>
  /**
   * For the tooltips. Optional, like each `description`: a browser can hold a
   * copy of this payload from before they were added.
   */
  items?: Record<string, { name: string; description: string | null; gold: number }>
}

/** Every stats call takes the same scope, so one control drives the whole site. */
type Scoped = { scope?: QueueScope }

/** Mirrors the API's fearless board: what a night has used up, worked out on every read. */
export type FearlessPick = {
  championId: number
  championName: string
  playerName: string
  memberSlug: string | null
  side: CustomSide
}

export type FearlessGame = {
  id: number
  /** 1, 2, 3… among the games that count; null for an excluded one. */
  number: number | null
  label: string | null
  playedAt: string
  endedAt: string
  excluded: boolean
  picks: FearlessPick[]
}

export type FearlessBurn = {
  championId: number
  /** 'earlier': burned on the night this one continues. */
  source: 'played' | 'manual' | 'earlier'
  by: { playerName: string; memberSlug: string | null; gameNumber: number }[]
}

export type FearlessBoard = {
  night: { id: number; label: string | null; startedAt: string; endsAt: string; active: boolean }
  /** The earlier night this one continues, and how many champions it carried over. */
  continues: { id: number; label: string | null; startedAt: string; carried: number } | null
  games: FearlessGame[]
  burned: FearlessBurn[]
  freed: number[]
}

export type RouletteSide = 'blue' | 'red'
export type RouletteSeat = {
  puuid: string | null
  name: string
  bot: boolean
  /** A bot's champion. */
  championId?: number | null
}

/** The role roulette as every page sees it, polled every two seconds. */
export type RouletteView = {
  serverTime: string
  lobby: {
    id: number
    source: 'capture' | 'manual'
    updatedAt: string
    stale: boolean
    teams: Record<RouletteSide, RouletteSeat[]>
  } | null
  /** Per side, the seat playing each role in Top, Jungle, Mid, Bot, Support order. */
  draw: { id: number; revealAt: string; roles: Record<RouletteSide, (number | null)[]> } | null
}

export type RouletteCard = {
  slug: string
  displayName: string
  tag: string | null
  tier: string | null
  rank: string | null
  leaguePoints: number | null
  winRate: number
  games: number
  championId: number | null
  championName: string | null
}

type LesRank = { tier: string | null; rank: string | null; leaguePoints: number }

/** Road to a LAN (LES, INSALAN): Solo/Duo LP won per account since the event's start. */
export type LesBoard = {
  event: { key: string; name: string; startsAt: string; endsAt: string; finished: boolean }
  totals: { lpGained: number; games: number; activeAccounts: number; accounts: number }
  entries: {
    memberSlug: string
    displayName: string
    riotId: string
    profileIconId: number | null
    start: LesRank | null
    current: LesRank | null
    lpGained: number
    games: number
    wins: number
    losses: number
    since: string | null
    team: string | null
  }[]
  teams: {
    key: string
    name: string
    lpGained: number
    games: number
    activeAccounts: number
    accounts: number
    /** Each member once, at their best account's current rank, on the ladder scale. */
    averagePoints: number | null
    rankedMembers: number
    members: number
  }[]
}

/** The LANs the site follows, as the API names them. */
export type LanEventKey = 'les' | 'insalan'

/** A player registered for INSALAN, with the Solo/Duo rank Pasen last read. */
export type InsalanPlayer = {
  riotId: string
  role: 'player' | 'substitute'
  isCaptain: boolean
  /** 'not-found': no such Riot ID on EUW; 'invalid': listed without a #TAG; 'pending': not read yet. */
  status: 'pending' | 'ranked' | 'unranked' | 'not-found' | 'invalid'
  tier: string | null
  rank: string | null
  leaguePoints: number | null
  wins: number | null
  losses: number | null
  points: number | null
  memberSlug: string | null
  /** The lane they play most, in `laneGames` of the `laneSample` ranked games read; null when unknown. */
  lane: DraftRole | null
  laneGames: number | null
  laneSample: number | null
}

/** Every INSALAN team, ranked by its starters' average elo. */
export type InsalanTeamsBoard = {
  tournament: {
    name: string
    page: string
    teams: number
    validatedTeams: number
    players: number
    checkedAt: string | null
    /** When the ranks are next read; null before the first read. */
    nextCheckAt: string | null
  }
  teams: {
    place: number | null
    externalId: number
    name: string
    validated: boolean
    averagePoints: number | null
    rankedPlayers: number
    starters: number
    ours: boolean
    players: InsalanPlayer[]
  }[]
}

/** A draft as everyone sees it, polled every second. */
export type DraftView = {
  id: number
  nightId: number | null
  serverTime: string
  createdAt: string
  stepStartedAt: string
  finishedAt: string | null
  seats: { blue: boolean; red: boolean }
  hover: number | null
  current: { step: number; side: 'blue' | 'red'; kind: 'ban' | 'pick' } | null
  actions: import('@pasen/shared').DraftAction[]
  burned: number[]
  /** The coin toss, if a captain called one. The winner sits down first. */
  toss: { call: CoinFace; result: CoinFace; landsAt: string } | null
}

export type CoinFace = 'heads' | 'tails'

/** One group on the front page: who is in it, and what is happening there now. */
export type GroupCard = {
  slug: string
  name: string
  members: { slug: string; displayName: string; profileIconId: number | null }[]
  inGame: number
  gamesToday: number
  fearless: { label: string | null; burned: number } | null
}

export const api = {
  health: () => apiFetch<HealthResponse>('/health'),
  status: () => apiFetch<SiteStatus>('/api/status'),
  staticData: () => apiFetch<StaticData>('/api/static'),
  group: (slug: string, params: Scoped = {}) =>
    apiFetch<GroupOverview>(`/api/groups/${slug}${searchOf(params)}`),
  feed: (slug: string, params: { date?: string } & Scoped = {}) =>
    apiFetch<DailyFeed>(`/api/groups/${slug}/feed${searchOf(params)}`),
  live: (slug: string) => apiFetch<{ games: LiveGame[] }>(`/api/groups/${slug}/live`),
  member: (slug: string) => apiFetch<MemberProfile>(`/api/members/${slug}`),
  championPool: (slug: string, params: Scoped = {}) =>
    apiFetch<ChampionPool>(`/api/members/${slug}/champions${searchOf(params)}`),
  matches: (slug: string, params: { cursor?: string; limit?: number } & Scoped = {}) =>
    apiFetch<MatchHistory>(`/api/members/${slug}/matches${searchOf(params)}`),
  lpHistory: (slug: string, params: { queueType?: string } = {}) =>
    apiFetch<{ points: LpPoint[] }>(`/api/members/${slug}/lp-history${searchOf(params)}`),
  duos: (slug: string, params: Scoped = {}) =>
    apiFetch<DuoStats>(`/api/groups/${slug}/duos${searchOf(params)}`),
  leaderboards: (slug: string, params: { period?: 'week' | 'month' | 'all' } & Scoped = {}) =>
    apiFetch<Leaderboards>(`/api/groups/${slug}/leaderboards${searchOf(params)}`),
  groupChampions: (slug: string, params: Scoped = {}) =>
    apiFetch<GroupChampionPool>(`/api/groups/${slug}/champions${searchOf(params)}`),
  ladder: (slug: string) => apiFetch<LadderStanding>(`/api/members/${slug}/ladder`),
  profileCard: (slug: string, params: Scoped = {}) =>
    apiFetch<ProfileCardStats>(`/api/members/${slug}/card${searchOf(params)}`),
  match: (slug: string, matchId: string) =>
    apiFetch<MatchDetail>(`/api/groups/${slug}/matches/${matchId}`),
  customGames: (slug: string) =>
    apiFetch<{ games: CustomGame[] }>(`/api/groups/${slug}/customs`),
  customDashboard: (slug: string) =>
    apiFetch<CustomDashboard>(`/api/groups/${slug}/customs/dashboard`),
  customStandings: (slug: string) =>
    apiFetch<CustomStandings>(`/api/groups/${slug}/customs/standings`),
  customGame: (slug: string, id: number) =>
    apiFetch<CustomGame>(`/api/groups/${slug}/customs/${id}`),
  /**
   * Null when the group never ran a fearless night (the API answers 204). Not
   * undefined: TanStack Query counts undefined data as a failed query.
   */
  fearless: async (slug: string) =>
    (await apiFetch<FearlessBoard | undefined>(`/api/groups/${slug}/fearless`)) ?? null,
  activity: (slug: string, params: Scoped = {}) =>
    apiFetch<{ days: ActivityDay[] }>(`/api/groups/${slug}/activity${searchOf(params)}`),

  groups: () => apiFetch<{ groups: GroupCard[] }>('/api/groups'),
  /** Undefined when the group never drafted. */
  currentDraft: (slug: string) => apiFetch<DraftView | undefined>(`/api/groups/${slug}/drafts/current`),
  nightDrafts: (slug: string, nightId: number) =>
    apiFetch<{ drafts: DraftView[] }>(`/api/groups/${slug}/drafts?night=${nightId}`),
  createDraft: (slug: string) => apiFetch<DraftView>(`/api/groups/${slug}/drafts`, { method: 'POST' }),
  /** After a coin toss, the caller sends their toss token to sit down first. */
  takeSeat: (slug: string, id: number, side: 'blue' | 'red', tossToken?: string | null) =>
    apiFetch<{ side: 'blue' | 'red'; token: string }>(`/api/groups/${slug}/drafts/${id}/seats`, {
      method: 'POST',
      body: JSON.stringify({ side }),
      headers: tossToken ? { 'x-draft-toss': tossToken } : undefined,
    }),
  callToss: (slug: string, id: number, call: CoinFace) =>
    apiFetch<{ token: string; draft: DraftView }>(`/api/groups/${slug}/drafts/${id}/toss`, {
      method: 'POST',
      body: JSON.stringify({ call }),
    }),
  cancelToss: (slug: string, id: number, tossToken: string) =>
    apiFetch<void>(`/api/groups/${slug}/drafts/${id}/toss`, { method: 'DELETE', headers: { 'x-draft-toss': tossToken } }),
  leaveSeat: (slug: string, id: number, side: 'blue' | 'red', token: string) =>
    apiFetch<void>(`/api/groups/${slug}/drafts/${id}/seats/${side}`, {
      method: 'DELETE',
      headers: { 'x-draft-seat': token },
    }),
  hoverDraft: (slug: string, id: number, token: string, championId: number | null) =>
    apiFetch<{ hover: number | null }>(`/api/groups/${slug}/drafts/${id}/hover`, {
      method: 'PUT',
      headers: { 'x-draft-seat': token },
      body: JSON.stringify({ championId }),
    }),
  lockDraft: (slug: string, id: number, token: string, championId: number) =>
    apiFetch<DraftView>(`/api/groups/${slug}/drafts/${id}/actions`, {
      method: 'POST',
      headers: { 'x-draft-seat': token },
      body: JSON.stringify({ championId }),
    }),
  cancelDraft: (id: number) => apiFetch<void>(`/api/admin/drafts/${id}`, { method: 'DELETE' }),
  /** The captain takes back the pick or ban they just locked. */
  undoDraft: (slug: string, id: number, token: string) =>
    apiFetch<DraftView>(`/api/groups/${slug}/drafts/${id}/undo`, { method: 'POST', headers: { 'x-draft-seat': token } }),
  /** The admin takes back the last pick or ban, whoever locked it. */
  adminUndoDraft: (id: number) => apiFetch<DraftView>(`/api/admin/drafts/${id}/undo`, { method: 'POST' }),
  freeDraftSeat: (id: number, side: 'blue' | 'red') =>
    apiFetch<void>(`/api/admin/drafts/${id}/seats/${side}`, { method: 'DELETE' }),
  insalanTeams: (slug: string) => apiFetch<InsalanTeamsBoard>(`/api/groups/${slug}/events/insalan/teams`),
  lanEvent: (slug: string, event: LanEventKey) => apiFetch<LesBoard>(`/api/groups/${slug}/events/${event}`),
  roulette: (slug: string) => apiFetch<RouletteView>(`/api/groups/${slug}/roulette`),
  rouletteCards: (slug: string) =>
    apiFetch<{ cards: Record<string, RouletteCard> }>(`/api/groups/${slug}/roulette/cards`),
  drawRoles: (group: string) =>
    apiFetch<{ id: number; revealAt: string }>(`/api/admin/groups/${group}/roulette/draw`, { method: 'POST' }),
  setRouletteTeams: (group: string, teams: Record<RouletteSide, RouletteSeat[]>) =>
    apiFetch<{ id: number }>(`/api/admin/groups/${group}/roulette/lobby`, {
      method: 'PUT',
      body: JSON.stringify({ teams }),
    }),

  session: () => apiFetch<Session>('/api/admin/session'),
  signIn: (email: string, password: string) =>
    apiFetch<{ email: string; role: UserRole }>('/api/admin/session', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  signUp: (payload: { email: string; password: string; fullName?: string }) =>
    apiFetch<{ email: string; role: UserRole }>('/api/account', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  signOut: () => apiFetch<void>('/api/admin/session', { method: 'DELETE' }),
  changePassword: (currentPassword: string, password: string) =>
    apiFetch<void>('/api/account/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, password }),
    }),
  requestPlayer: (memberSlug: string) =>
    apiFetch<{ requestedMemberSlug: string; requestedMemberName: string }>('/api/account/player-request', {
      method: 'PUT',
      body: JSON.stringify({ memberSlug }),
    }),
  cancelPlayerRequest: () => apiFetch<void>('/api/account/player-request', { method: 'DELETE' }),

  users: () => apiFetch<{ users: AdminUser[] }>('/api/admin/users'),
  updateUser: (id: number, patch: UserPatch) =>
    apiFetch<AdminUser>(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  /** The team list as copied from insalan.fr, whole: the API keeps what it needs. */
  importInsalanTeams: (list: unknown) =>
    apiFetch<InsalanImportReport>('/api/admin/insalan/teams', { method: 'POST', body: JSON.stringify({ list }) }),

  adminStatus: () => apiFetch<AdminStatus>('/api/admin/status'),
  setRiotKey: (key: string) =>
    apiFetch<AdminStatus['riotKey']>('/api/admin/riot-key', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),
  addAccount: (
    group: string,
    payload: { riotId: string; platform: string; memberSlug?: string; memberName?: string }
  ) =>
    apiFetch<{ id: number; riotId: string; displayName: string }>(
      `/api/admin/groups/${group}/accounts`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  addAlias: (accountId: number, riotId: string) =>
    apiFetch<{ id: number; riotId: string; source: 'riot' | 'manual' }>(`/api/admin/accounts/${accountId}/aliases`, {
      method: 'POST',
      body: JSON.stringify({ riotId }),
    }),
  setMainAccount: (accountId: number) =>
    apiFetch<{ slug: string; displayName: string }>(`/api/admin/accounts/${accountId}/main`, { method: 'POST' }),
  removeAlias: (id: number) => apiFetch<void>(`/api/admin/aliases/${id}`, { method: 'DELETE' }),
  removeAccount: (id: number) =>
    apiFetch<void>(`/api/admin/accounts/${id}`, { method: 'DELETE' }),
  resyncAccount: (id: number) =>
    apiFetch<{ id: number }>(`/api/admin/accounts/${id}/resync`, { method: 'POST' }),
  /** A member's colour. Their name is not set here: it follows their first account's Riot ID. */
  updateMember: (slug: string, payload: { accentColor?: string | null }) =>
    apiFetch<{ slug: string }>(`/api/admin/members/${slug}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  customs: (group: string) =>
    apiFetch<CustomGameSummary[]>(`/api/admin/groups/${group}/customs`),
  uploadCustom: (
    group: string,
    payload: { capture: unknown; fileName: string; capturedAt: string; label?: string }
  ) =>
    apiFetch<CustomGameSummary & { duplicate: boolean }>(
      `/api/admin/groups/${group}/customs`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  removeCustom: (id: number) =>
    apiFetch<void>(`/api/admin/customs/${id}`, { method: 'DELETE' }),
  captureDevices: (group: string) =>
    apiFetch<CaptureDevice[]>(`/api/admin/groups/${group}/devices`),
  /** The one response that carries the token - it is not stored and cannot be shown again. */
  pairCaptureDevice: (group: string, name: string) =>
    apiFetch<{ id: number; name: string; token: string }>(`/api/admin/groups/${group}/devices`, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  revokeCaptureDevice: (id: number) =>
    apiFetch<void>(`/api/admin/devices/${id}`, { method: 'DELETE' }),

  /** `winner: null` hands the result back to the capture. */
  updateCustom: (id: number, patch: { winner?: CustomSide | null; label?: string | null }) =>
    apiFetch<{ id: number; label: string | null; winnerOverride: CustomSide | null }>(
      `/api/admin/customs/${id}`,
      { method: 'PATCH', body: JSON.stringify(patch) }
    ),
  startFearless: (group: string, label?: string, since?: string, continues?: number) =>
    apiFetch<FearlessBoard>(`/api/admin/groups/${group}/fearless`, {
      method: 'POST',
      body: JSON.stringify({ label: label || null, since, continues }),
    }),
  updateFearless: (
    id: number,
    patch: { label?: string | null; ended?: true; excludedCustomIds?: number[]; continuesPrevious?: boolean }
  ) =>
    apiFetch<FearlessBoard>(`/api/admin/fearless/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  adjustFearless: (id: number, championId: number, kind: 'burn' | 'free') =>
    apiFetch<FearlessBoard>(`/api/admin/fearless/${id}/champions/${championId}`, {
      method: 'PUT',
      body: JSON.stringify({ kind }),
    }),
  unadjustFearless: (id: number, championId: number) =>
    apiFetch<FearlessBoard>(`/api/admin/fearless/${id}/champions/${championId}`, {
      method: 'DELETE',
    }),
}

function searchOf(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.append(key, String(value))
    }
  }
  const query = search.toString()
  return query ? `?${query}` : ''
}
