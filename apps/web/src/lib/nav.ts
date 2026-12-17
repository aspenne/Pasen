/**
 * The five places of a group. Every older page now lives under one of them:
 * Insights became Stats, Fearless a tab of Customs, LES and INSALAN tabs of
 * LAN, and the draft and the role roulette belong to Customs.
 */
export type Section = {
  key: 'today' | 'players' | 'stats' | 'customs' | 'lan'
  to: '/$group' | '/$group/players' | '/$group/stats' | '/$group/customs' | '/$group/lan'
  label: string
}

export const SECTIONS: Section[] = [
  { key: 'today', to: '/$group', label: 'Today' },
  { key: 'players', to: '/$group/players', label: 'Players' },
  { key: 'stats', to: '/$group/stats', label: 'Stats' },
  { key: 'customs', to: '/$group/customs', label: 'Customs' },
  { key: 'lan', to: '/$group/lan', label: 'LAN' },
]

/** Pages that sit outside their section's folder but still belong to it. */
const BELONGS: Record<string, Section['key']> = {
  draft: 'customs',
  roulette: 'customs',
  fearless: 'customs',
  insights: 'stats',
  les: 'lan',
  insalan: 'lan',
}

/** The section a path inside a group belongs to, lit in the side bar. */
export function sectionOf(pathname: string, group: string): Section['key'] {
  const rest = pathname.replace(new RegExp(`^/${group}/?`), '').split('/')[0] ?? ''
  if (rest === '') return 'today'
  const direct = SECTIONS.find((section) => section.key === rest)
  if (direct) return direct.key
  return BELONGS[rest] ?? 'today'
}

/** How the account button names whoever is signed in. */
export function roleLabel(session: { admin: boolean; role: string | null }): string {
  if (session.admin) return 'Admin'
  return session.role === 'member' ? 'Member' : 'Signed in'
}
