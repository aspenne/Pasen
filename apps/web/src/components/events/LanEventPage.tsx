import { Link, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { QueueScope } from '@pasen/shared'
import { ChevronDownIcon, ChevronsUpDownIcon } from 'lucide-react'

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type LanEventKey, type LesBoard } from '@/lib/api'
import { profileIcon, useStaticData } from '@/lib/ddragon'
import { tierCrest } from '@/lib/format'
import { pointsLabel, signed } from '@/lib/ladder'
import { entriesFor, lanDay, sinceLabel, type LesFilter } from '@/lib/les'

type Entry = LesBoard['entries'][number]

const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

/** "Diamond I" and "14 LP", apart, the way the rank column sets them. */
function rankParts(rank: Entry['current']): { tier: string; lp: string } | null {
  if (!rank?.tier) return null
  const upper = rank.tier.toUpperCase()
  const name = upper.charAt(0) + upper.slice(1).toLowerCase()
  return { tier: APEX.has(upper) ? name : `${name} ${rank.rank ?? ''}`.trim(), lp: `${rank.leaguePoints} LP` }
}

/**
 * Road to a LAN (Lyon e-Sport, INSALAN): who has climbed most in Solo/Duo
 * since the event's start, and who has played. Every account counts on its
 * own, so a smurf is its own line rather than part of its owner's total.
 */
export function LanEventPage({ group, event }: { group: string; event: LanEventKey }) {
  const { scope } = useSearch({ from: '/$group' })
  const [sort, setSort] = useState<'lp' | 'games'>('lp')
  // The LAN's players first: the rest of the group is one click away.
  const [filter, setFilter] = useState<LesFilter>('teams')
  const { data: staticData } = useStaticData()
  const { data: board, isPending, isError } = useQuery({
    queryKey: ['lan-event', group, event],
    queryFn: () => api.lanEvent(group, event),
    refetchInterval: 5 * 60_000,
  })

  if (isPending) return <Skeleton className="h-[520px] rounded-[12px]" />
  if (isError || !board) {
    return (
      <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
        Could not load the board. Reload the page in a moment.
      </p>
    )
  }

  const shown = entriesFor(board.entries, filter)
  const played = shown.filter((entry) => entry.games > 0)
  const resting = shown.filter((entry) => entry.games === 0)
  const teamName = new Map(board.teams.map((team) => [team.key, team.name]))
  const ordered =
    sort === 'lp' ? played : [...played].sort((a, b) => b.games - a.games || b.lpGained - a.lpGained)
  // A member with more than one account gets their Riot ID shown, to tell the lines apart.
  const accountsPerMember = new Map<string, number>()
  for (const entry of board.entries) {
    accountsPerMember.set(entry.memberSlug, (accountsPerMember.get(entry.memberSlug) ?? 0) + 1)
  }
  const filters: [LesFilter, string][] = [
    ['teams', board.teams.length === 2 ? 'Both teams' : 'All teams'],
    ...board.teams.map((team): [LesFilter, string] => [team.key as LesFilter, team.name]),
    ['everyone', 'Everyone'],
  ]

  const head = (value: 'lp' | 'games', label: string, width: string) => {
    const active = sort === value
    const Icon = active ? ChevronDownIcon : ChevronsUpDownIcon
    return (
      <button
        type="button"
        onClick={() => setSort(value)}
        aria-pressed={active}
        className={`flex shrink-0 items-center justify-end gap-1 text-[13px] ${width} ${
          active ? 'font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
        }`}
      >
        {label}
        <Icon className="size-3.5" aria-hidden />
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <TeamsRecap teams={board.teams} since={lanDay(board.event.startsAt)} />

      <section className="overflow-x-auto rounded-[12px] bg-panel px-5 pt-3.5 pb-2">
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
          <h2 className="text-[19px] font-bold text-ink">LP won by player</h2>
          <Select value={filter} onValueChange={(value) => setFilter(value as LesFilter)}>
            <SelectTrigger aria-label="Show" className="h-10 min-w-[150px] rounded-[8px] border-0 bg-panel-raised pr-3 pl-4 text-[15px] font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {filters.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="mt-2 min-w-[920px]">
          <div className="flex h-7 items-center gap-5">
            <span className="flex-1 text-[13px] font-medium text-ink-muted">Player</span>
            <span className="w-[200px] shrink-0 text-[13px] font-medium text-ink-muted">Team</span>
            <span className="w-[220px] shrink-0 text-[13px] font-medium text-ink-muted">Rank now</span>
            {head('games', 'Games', 'w-[110px]')}
            {head('lp', 'LP won', 'w-[90px]')}
          </div>
          <ol className="divide-y divide-line">
            {[...ordered, ...resting].map((entry) => (
              <Row
                key={entry.riotId}
                entry={entry}
                group={group}
                scope={scope}
                version={staticData?.version ?? null}
                showRiotId={(accountsPerMember.get(entry.memberSlug) ?? 0) > 1}
                team={(entry.team && teamName.get(entry.team)) || null}
              />
            ))}
          </ol>
          {shown.length === 0 && <p className="py-3 text-[15px] text-ink-muted">Nobody to show here.</p>}
        </div>
      </section>
      <p className="text-[14px] font-medium text-ink-muted">
        Solo/Duo LP won since {lanDay(board.event.startsAt)}, until the LAN on {lanDay(board.event.endsAt)}. Every
        account counts on its own.
      </p>
    </div>
  )
}

function Row({
  entry,
  group,
  scope,
  version,
  showRiotId,
  team,
}: {
  entry: Entry
  group: string
  scope: QueueScope
  version: string | null
  showRiotId: boolean
  team: string | null
}) {
  const icon = profileIcon(version, entry.profileIconId)
  const rank = rankParts(entry.current)
  const crest = tierCrest(entry.current?.tier)
  const tone = entry.lpGained > 0 ? 'text-win' : entry.lpGained < 0 ? 'text-loss' : 'text-ink-muted'

  return (
    <li className="flex min-h-14 items-center gap-5 py-2">
      <span className="flex min-w-[180px] flex-1 items-center gap-2.5">
        {icon ? (
          <img src={icon} alt="" aria-hidden width={36} height={36} loading="lazy" className="size-9 shrink-0 rounded-[9px]" />
        ) : (
          <span aria-hidden className="size-9 shrink-0 rounded-[9px] bg-line-strong" />
        )}
        <span className="flex min-w-0 flex-col gap-px">
          <Link
            to="/$group/players/$member"
            params={{ group, member: entry.memberSlug }}
            search={{ scope }}
            className="truncate text-[15px] font-semibold text-ink hover:text-link"
          >
            {entry.displayName}
          </Link>
          {(showRiotId || entry.since) && (
            <span className="truncate text-[13px] font-medium text-ink-muted">
              {[showRiotId && entry.riotId, entry.since && sinceLabel(entry.since)].filter(Boolean).join(', ')}
            </span>
          )}
        </span>
      </span>
      <span className="w-[200px] shrink-0 truncate text-[15px] font-medium text-ink-muted">{team ?? '–'}</span>
      <span className="flex w-[220px] shrink-0 items-center gap-2">
        {crest && <img src={crest} alt="" aria-hidden width={22} height={22} className="size-[22px]" />}
        {rank ? (
          <>
            <span className="text-[15px] font-semibold text-ink">{rank.tier}</span>
            <span className="tnum text-[15px] font-medium text-ink-muted">{rank.lp}</span>
          </>
        ) : (
          <span className="text-[15px] font-medium text-ink-muted">Unranked</span>
        )}
      </span>
      <span className="tnum w-[110px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
        {entry.games > 0 ? `${entry.wins}W ${entry.losses}L` : 'No game yet'}
      </span>
      <span className={`tnum w-[90px] shrink-0 text-right text-[16px] font-bold ${tone}`}>
        {entry.games > 0 ? signed(entry.lpGained) : '–'}
      </span>
    </li>
  )
}

/** Each team's LP since the start, as a bar either side of zero. */
function TeamsRecap({ teams, since }: { teams: LesBoard['teams']; since: string }) {
  if (teams.length === 0) return null
  const sorted = [...teams].sort((a, b) => b.lpGained - a.lpGained)
  const widest = Math.max(1, ...teams.map((team) => Math.abs(team.lpGained)))
  return (
    <section className="overflow-x-auto rounded-[12px] bg-panel px-5 pt-4 pb-1.5">
      <div className="flex h-7 items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold text-ink">LP won by team</h2>
        <span className="text-[14px] font-medium text-ink-muted">Since {since}</span>
      </div>
      <ul className="min-w-[920px] divide-y divide-line">
        {sorted.map((team) => {
          const share = (Math.abs(team.lpGained) / widest) * 50
          const tone = team.lpGained > 0 ? 'text-win' : team.lpGained < 0 ? 'text-loss' : 'text-ink-muted'
          return (
            <li key={team.key} className="flex h-[62px] items-center gap-6">
              <span className="min-w-[150px] flex-1 truncate text-[17px] font-bold text-ink">{team.name}</span>
              <span className="w-[200px] shrink-0 truncate text-[15px] font-medium text-ink-muted">
                {team.averagePoints === null
                  ? 'Nobody ranked'
                  : `${pointsLabel(team.averagePoints)} average`}
              </span>
              <span className="w-[190px] shrink-0 text-[15px] font-medium text-ink-muted">
                {team.activeAccounts} of {team.accounts} playing, {team.games} {team.games === 1 ? 'game' : 'games'}
              </span>
              <span aria-hidden className="relative h-4 w-[260px] shrink-0">
                <span
                  className={`absolute top-[3px] h-2.5 rounded-[3px] ${team.lpGained >= 0 ? 'bg-win' : 'bg-loss'}`}
                  style={
                    team.lpGained >= 0
                      ? { left: 'calc(50% + 1px)', width: `${share}%` }
                      : { right: 'calc(50% + 1px)', width: `${share}%` }
                  }
                />
                <span className="absolute top-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-ink-muted" />
              </span>
              <span className={`tnum w-[60px] shrink-0 text-right text-[19px] font-bold ${tone}`}>{signed(team.lpGained)}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
