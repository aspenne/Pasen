/** One hue per person, held across every screen so a colour always means the same human. */
const MEMBER_COLORS = [
  'var(--color-member-1)',
  'var(--color-member-2)',
  'var(--color-member-3)',
  'var(--color-member-4)',
  'var(--color-member-5)',
  'var(--color-member-6)',
  'var(--color-member-7)',
  'var(--color-member-8)',
]

/**
 * Colour follows the person, not their rank in a list, so a filter that hides
 * someone must never repaint everybody else. The roster order is stable, and an
 * explicit accent from the admin always wins.
 */
export function memberColor(accentColor: string | null, rosterIndex: number): string {
  return accentColor ?? MEMBER_COLORS[rosterIndex % MEMBER_COLORS.length]
}

/**
 * The same hues as literals. Charts paint to canvas, which cannot resolve a CSS
 * variable and silently draws the wrong colour instead of failing - so anything
 * handed to ECharts takes this, and anything handed to CSS takes the one above.
 */
const MEMBER_HEX = [
  '#3987e5',
  '#d95926',
  '#199e70',
  '#c98500',
  '#d55181',
  '#008300',
  '#9085e9',
  '#e66767',
]

export function memberHex(accentColor: string | null, rosterIndex: number): string {
  return accentColor ?? MEMBER_HEX[rosterIndex % MEMBER_HEX.length]
}

export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

export function kda(kills: number, deaths: number, assists: number): string {
  // A deathless game is a perfect ratio, not a division by zero.
  return (((kills + assists) / Math.max(deaths, 1)) * 1).toFixed(2)
}

/**
 * A player's page on dpm.lol, from their Riot ID. Spaces around the # are
 * dropped, as Riot drops them: "Capitano #AF77" is Capitano#AF77.
 */
export function dpmUrl(riotId: string | null): string | null {
  const at = riotId?.lastIndexOf('#') ?? -1
  if (!riotId || at === -1) return null
  const name = riotId.slice(0, at).trim()
  const tag = riotId.slice(at + 1).trim()
  if (!name || !tag) return null
  return `https://dpm.lol/${encodeURIComponent(name)}-${encodeURIComponent(tag)}`
}

/** 24312 as 24.3k: damage and gold read in thousands. */
export function compactNumber(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
}

/** Creep score, with the rate that compares across game lengths. */
export function csLine(cs: number, seconds: number): string {
  return seconds > 0 ? `${cs} cs · ${(cs / (seconds / 60)).toFixed(1)}/min` : `${cs} cs`
}

export function timeAgo(iso: string, now = Date.now()): string {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

export function clockTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(iso))
}

const QUEUE_LABELS: Record<string, string> = {
  ranked_solo: 'Ranked solo',
  ranked_flex: 'Ranked flex',
  normal: 'Normal',
  aram: 'ARAM',
  arena: 'Arena',
  custom: 'Inhouse',
  other: 'Other',
}

export function queueLabel(queueGroup: string): string {
  return QUEUE_LABELS[queueGroup] ?? 'Other'
}

const POSITION_LABELS: Record<string, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungle',
  MIDDLE: 'Mid',
  BOTTOM: 'Bot',
  UTILITY: 'Support',
}

export function positionLabel(position: string | null): string | null {
  return position ? (POSITION_LABELS[position] ?? null) : null
}

const TIERS = [
  'IRON',
  'BRONZE',
  'SILVER',
  'GOLD',
  'PLATINUM',
  'EMERALD',
  'DIAMOND',
  'MASTER',
  'GRANDMASTER',
  'CHALLENGER',
] as const

/**
 * The CSS colour for a ranked tier. Never the only thing saying which tier this
 * is - Master and Diamond are indistinguishable under protanopia - so always
 * render the tier's name, and usually its crest, alongside it.
 */
export function tierColor(tier: string | null | undefined): string {
  const key = (tier ?? '').toUpperCase()
  return TIERS.includes(key as (typeof TIERS)[number])
    ? `var(--color-tier-${key.toLowerCase()})`
    : 'var(--color-tier-unranked)'
}

/** Riot's own crest art, served as SVG so it stays sharp at any size. */
export function tierCrest(tier: string | null | undefined): string | null {
  const key = (tier ?? '').toUpperCase()
  if (!TIERS.includes(key as (typeof TIERS)[number])) return null
  return `https://raw.communitydragon.org/latest/plugins/rcp-fe-lol-static-assets/global/default/images/ranked-mini-crests/${key.toLowerCase()}.svg`
}

/** "Master I · 789 LP", with the apex tiers dropping their meaningless division. */
export function rankLabel(rank: {
  tier: string | null
  rank: string | null
  leaguePoints: number
}): string {
  if (!rank.tier) return 'Unranked'
  const apex = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(rank.tier.toUpperCase())
  const tier = rank.tier.charAt(0) + rank.tier.slice(1).toLowerCase()
  return apex ? `${tier} · ${rank.leaguePoints} LP` : `${tier} ${rank.rank} · ${rank.leaguePoints} LP`
}

const TIER_INITIALS: Record<string, string> = {
  IRON: 'I',
  BRONZE: 'B',
  SILVER: 'S',
  GOLD: 'G',
  PLATINUM: 'P',
  EMERALD: 'E',
  DIAMOND: 'D',
  MASTER: 'M',
  GRANDMASTER: 'GM',
  CHALLENGER: 'C',
}

/**
 * "D2 · 41 LP" - terse enough for a row of ten players, and still carrying the
 * tier in text so the crest and its colour are never the only thing saying it.
 */
export function rankShort(rank: {
  tier: string | null
  rank: string | null
  leaguePoints: number
} | null): string {
  if (!rank?.tier) return 'Unranked'
  const initial = TIER_INITIALS[rank.tier.toUpperCase()] ?? rank.tier.charAt(0)
  const apex = ['M', 'GM', 'C'].includes(initial)
  const division = apex || !rank.rank ? '' : ROMAN[rank.rank] ?? rank.rank
  return `${initial}${division} · ${rank.leaguePoints} LP`
}

const ROMAN: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4' }

// Ordering lives in the shared package: the worker compares standings too.
export { TIER_ORDER, rankScore } from '@pasen/shared'

/**
 * The ranked ladder a scope is asking about, if it is asking about one.
 *
 * Only two of the scopes name a ranked queue. The rest - Summoner's Rift,
 * normals, ARAM, Arena, everything - span queues with no ladder between them,
 * and ordering a roster by a ladder that does not cover the games being shown
 * would be inventing a standing. Those fall back to solo queue, which is the
 * one everybody recognises and the only one a row can state without
 * qualification.
 */
export function rankedQueueFor(scope: string): string {
  if (scope === 'ranked_flex') return 'RANKED_FLEX_SR'
  return 'RANKED_SOLO_5x5'
}
