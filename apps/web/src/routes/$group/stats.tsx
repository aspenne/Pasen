import { createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'

import { PageHeader, PageTabs } from '@/components/layout/PageHeader'
import { useShellTools } from '@/components/layout/shell'
import { Segmented } from '@/components/player/PlayerPanels'
import {
  ActivityPanels,
  DuosTable,
  GroupChampions,
  LeaderboardGrid,
  TitlesTable,
  type MemberLookup,
} from '@/components/stats/StatsPanels'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type Leaderboards } from '@/lib/api'
import { todayIn } from '@/lib/calendar'
import { useStaticData } from '@/lib/ddragon'

type Tab = 'leaderboards' | 'titles' | 'duos' | 'champions' | 'activity'
type Period = Leaderboards['period']

const TABS: { key: Tab; label: string }[] = [
  { key: 'leaderboards', label: 'Leaderboards' },
  { key: 'titles', label: 'Titles' },
  { key: 'duos', label: 'Duos' },
  { key: 'champions', label: 'Champions' },
  { key: 'activity', label: 'Activity' },
]

const PERIODS: { value: Period; label: string }[] = [
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
  { value: 'all', label: 'All time' },
]

type StatsSearch = { tab?: Exclude<Tab, 'leaderboards'>; period?: Exclude<Period, 'week'> }

/** The tab and the period live in the URL, so a board can be linked to. */
export const Route = createFileRoute('/$group/stats')({
  validateSearch: (search: Record<string, unknown>): StatsSearch => ({
    tab: TABS.some((tab) => tab.key === search.tab && tab.key !== 'leaderboards')
      ? (search.tab as StatsSearch['tab'])
      : undefined,
    period: search.period === 'month' || search.period === 'all' ? search.period : undefined,
  }),
  component: Stats,
})

function Stats() {
  const { group } = useParams({ from: '/$group/stats' })
  const { scope } = useSearch({ from: '/$group' })
  const { tab = 'leaderboards', period = 'week' } = Route.useSearch()
  const navigate = Route.useNavigate()
  const shell = useShellTools()

  const { data: staticData } = useStaticData()
  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  const byPeriod = tab === 'leaderboards' || tab === 'titles'
  const { data: boards } = useQuery({
    queryKey: ['leaderboards', group, period, scope],
    queryFn: () => api.leaderboards(group, { period, scope }),
    enabled: byPeriod,
  })
  const { data: duos } = useQuery({
    queryKey: ['duos', group, scope],
    queryFn: () => api.duos(group, { scope }),
    enabled: tab === 'duos',
  })
  const { data: pool } = useQuery({
    queryKey: ['group-champions', group, scope],
    queryFn: () => api.groupChampions(group, { scope }),
    enabled: tab === 'champions',
  })
  const { data: activity } = useQuery({
    queryKey: ['activity', group, scope],
    queryFn: () => api.activity(group, { scope }),
    enabled: tab === 'activity',
  })

  const member = useMemo<MemberLookup>(() => {
    const members = new Map(overview?.members.map((entry) => [entry.slug, entry]) ?? [])
    return (slug) => {
      const entry = members.get(slug)
      return { name: entry?.displayName ?? slug, iconId: entry?.accounts[0]?.profileIconId ?? null }
    }
  }, [overview])

  const search = (next: Tab) => ({
    scope,
    tab: next === 'leaderboards' ? undefined : next,
    period: period === 'week' ? undefined : period,
  })
  const tabs = TABS.map((entry) => ({
    label: entry.label,
    to: '/$group/stats' as const,
    params: { group },
    search: search(entry.key),
    exact: true,
    matchSearch: true,
  }))

  const loading = <Skeleton className="h-[420px] rounded-[12px]" />

  return (
    <div className="flex flex-col gap-[18px]">
      <PageHeader
        title="Stats"
        subtitle={
          overview
            ? `${overview.members.length} players, ${overview.members
                .reduce((sum, entry) => sum + entry.totals.games, 0)
                .toLocaleString('en-GB')} games together`
            : undefined
        }
        queue={false}
      />

      <PageTabs
        label="Stats"
        tabs={tabs}
        filters={
          <>
            {byPeriod && (
              <Segmented
                label="Period"
                options={PERIODS}
                value={period}
                onChange={(next) =>
                  navigate({ search: (prev) => ({ ...prev, period: next === 'week' ? undefined : next }), replace: true })
                }
              />
            )}
            {shell?.queue}
          </>
        }
      />

      {tab === 'leaderboards' && (boards ? (
        <LeaderboardGrid
          boards={boards.boards}
          totals={boards.totals}
          minimumGames={boards.minimumGames}
          member={member}
          version={staticData?.version ?? undefined}
        />
      ) : (
        loading
      ))}
      {tab === 'titles' &&
        (boards ? (
          <TitlesTable
            titles={boards.titles}
            minimumGames={boards.minimumGames}
            member={member}
            version={staticData?.version ?? undefined}
          />
        ) : (
          loading
        ))}
      {tab === 'duos' && (duos ? <DuosTable pairs={duos.pairs} member={member} version={staticData?.version ?? undefined} /> : loading)}
      {tab === 'champions' && (pool ? <GroupChampions pool={pool} staticData={staticData} /> : loading)}
      {tab === 'activity' &&
        (activity ? (
          <ActivityPanels days={activity.days} today={todayIn(overview?.timezone ?? 'Europe/Paris')} />
        ) : (
          loading
        ))}
    </div>
  )
}
