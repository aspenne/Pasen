import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ArrowLeftIcon, ChevronDownIcon } from 'lucide-react'
import { PLATFORM_SHORT, type Platform } from '@pasen/shared'

import { ExpandableGameRow, ResultPlate, WhoCell } from '@/components/GameRow'
import { PageTabs } from '@/components/layout/PageHeader'
import { useShellTools } from '@/components/layout/shell'
import { InhouseRecord } from '@/components/customs/InhouseRecord'
import {
  AgainstGroup,
  ChampionTable,
  LastGames,
  ProfileHero,
  Segmented,
  shortDate,
} from '@/components/player/PlayerPanels'
import { LpCurve } from '@/components/charts/LpCurve'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type MatchHistoryEntry, type StaticData } from '@/lib/api'
import { compareToGroup } from '@/lib/compare'
import { CUSTOM_SCOPE, inhouseRecordOf } from '@/lib/customs'
import { useStaticData } from '@/lib/ddragon'
import { clockTime, duration, positionLabel } from '@/lib/format'

type Tab = 'overview' | 'champions' | 'matches'

const LP_WINDOWS = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
  { value: null, label: 'All' },
] as const

/** The tab lives in the URL, so a player's match history can be linked to. */
export const Route = createFileRoute('/$group/players/$member')({
  validateSearch: (search: Record<string, unknown>): { tab?: Exclude<Tab, 'overview'> } =>
    search.tab === 'champions' || search.tab === 'matches' ? { tab: search.tab } : {},
  component: MemberPage,
})

function MemberPage() {
  const { group, member: memberSlug } = useParams({ from: '/$group/players/$member' })
  const { scope } = useSearch({ from: '/$group' })
  const { tab = 'overview' } = Route.useSearch()
  const [lpWindow, setLpWindow] = useState<number | null>(null)
  const shell = useShellTools()

  const { data: staticData } = useStaticData()
  const { data: profile, isPending } = useQuery({
    queryKey: ['member', memberSlug],
    queryFn: () => api.member(memberSlug),
  })
  const { data: pool } = useQuery({
    queryKey: ['pool', memberSlug, scope],
    queryFn: () => api.championPool(memberSlug, { scope }),
  })
  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  const { data: lp } = useQuery({
    queryKey: ['lp', memberSlug],
    queryFn: () => api.lpHistory(memberSlug),
  })
  const { data: ladder } = useQuery({
    queryKey: ['ladder', memberSlug],
    queryFn: () => api.ladder(memberSlug),
    staleTime: 30 * 60_000,
  })
  const { data: boards } = useQuery({
    queryKey: ['leaderboards', group, 'all', scope],
    queryFn: () => api.leaderboards(group, { period: 'all', scope }),
  })
  const { data: live } = useQuery({
    queryKey: ['live', group],
    queryFn: () => api.live(group),
    refetchInterval: 20_000,
  })
  const { data: standings } = useQuery({
    queryKey: ['customs', group, 'standings'],
    queryFn: () => api.customStandings(group),
    enabled: scope === CUSTOM_SCOPE,
  })
  const history = useInfiniteQuery({
    queryKey: ['history', memberSlug, scope],
    queryFn: ({ pageParam }) => api.matches(memberSlug, { cursor: pageParam, limit: 20, scope }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })

  const rosterEntry = overview?.members.find((entry) => entry.slug === memberSlug)
  const totals = boards?.totals.find((entry) => entry.memberSlug === memberSlug)
  const account = profile?.accounts[0]
  const liveParticipant = live?.games
    .flatMap((game) => game.participants)
    .find((participant) => participant.memberSlug === memberSlug)
  const liveChampion = liveParticipant
    ? (staticData?.champions?.[String(liveParticipant.championId)]?.name ?? 'a champion')
    : null
  const syncing = profile?.accounts.some((entry) => entry.backfillState !== 'done')
  const entries = history.data?.pages.flatMap((page) => page.entries) ?? []
  const name = profile?.displayName ?? rosterEntry?.displayName ?? memberSlug
  const timezone = overview?.timezone ?? 'Europe/Paris'
  const customs = scope === CUSTOM_SCOPE

  const tabs = [
    { label: 'Overview', tab: undefined },
    { label: 'Champions', tab: 'champions' as const },
    { label: 'Matches', tab: 'matches' as const },
  ].map((entry) => ({
    label: entry.label,
    to: '/$group/players/$member' as const,
    params: { group, member: memberSlug },
    search: { scope, tab: entry.tab },
    exact: true,
    matchSearch: true,
  }))

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex h-10 items-center justify-between gap-3">
        <Link
          to="/$group/players"
          params={{ group }}
          search={{ scope }}
          className="flex items-center gap-2 text-[15px] font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeftIcon className="size-[17px]" aria-hidden />
          Players
        </Link>
        <span className="hidden min-[900px]:contents">{shell?.search}</span>
      </div>

      {isPending ? (
        <Skeleton className="h-[236px] rounded-[12px]" />
      ) : (
        <ProfileHero
          name={name}
          riotId={account?.riotId}
          level={account?.summonerLevel}
          profileIconId={account?.profileIconId ?? null}
          ranks={rosterEntry?.ranks ?? []}
          ladder={ladder}
          liveChampion={liveChampion}
          championId={pool?.entries[0]?.championId}
          staticData={staticData}
        />
      )}

      {syncing && (
        <p className="rounded-[12px] bg-panel px-5 py-3 text-[15px] font-medium text-ink-muted">
          Still pulling history from Riot. The numbers below will keep growing.
        </p>
      )}

      <PageTabs label={name} tabs={tabs} filters={shell?.queue} />

      {tab === 'overview' && (
        <>
          {customs && <InhouseRecord record={standings ? inhouseRecordOf(standings.standings, memberSlug) : null} />}

          <section className="flex flex-col gap-4 rounded-[12px] bg-panel px-5 py-[18px]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[19px] font-bold text-ink">Ranked solo over time</h2>
              <div className="flex flex-wrap items-center gap-3">
                {ladder?.position && (
                  <span className="text-[15px] font-medium text-ink-muted">
                    #{ladder.position.toLocaleString('en-GB')} in{' '}
                    {PLATFORM_SHORT[ladder.platform as Platform] ?? ladder.platform}
                  </span>
                )}
                <Segmented
                  label="Period"
                  ground="bg-ground"
                  options={LP_WINDOWS.map((entry) => ({ value: entry.value, label: entry.label }))}
                  value={lpWindow}
                  onChange={setLpWindow}
                />
              </div>
            </div>
            <LpCurve points={lp?.points ?? []} queueLabel="Ranked solo" days={lpWindow} />
          </section>

          <div className="flex flex-col gap-[18px] min-[1100px]:flex-row min-[1100px]:items-start">
            {totals && boards ? (
              <AgainstGroup rows={compareToGroup(totals, boards.totals, scope === 'arena')} name={name} />
            ) : (
              <Skeleton className="h-[340px] flex-1 rounded-[12px]" />
            )}
            {entries.length > 0 ? (
              <LastGames entries={entries.slice(0, 20)} staticData={staticData} />
            ) : history.isPending ? (
              <Skeleton className="h-[340px] flex-1 rounded-[12px]" />
            ) : null}
          </div>
        </>
      )}

      {tab === 'champions' && <ChampionTable entries={pool?.entries ?? []} staticData={staticData} />}

      {tab === 'matches' &&
        (history.isPending ? (
          <Skeleton className="h-[420px] rounded-[12px]" />
        ) : entries.length === 0 ? (
          <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">No game in this queue yet.</p>
        ) : (
          <section aria-label="Matches" className="rounded-[12px] bg-panel px-5 pt-1.5 pb-2">
            <div className="divide-y divide-line">
              {entries.map((entry) => (
                <MatchRow
                  key={entry.matchId}
                  entry={entry}
                  group={group}
                  scope={scope}
                  timezone={timezone}
                  staticData={staticData}
                />
              ))}
            </div>
            {history.hasNextPage && (
              <button
                type="button"
                onClick={() => history.fetchNextPage()}
                disabled={history.isFetchingNextPage}
                className="flex h-10 items-center gap-2 text-[15px] font-semibold text-link hover:text-ink disabled:opacity-60"
              >
                {history.isFetchingNextPage ? 'Loading…' : 'Show 20 more games'}
                <ChevronDownIcon className="size-[17px]" aria-hidden />
              </button>
            )}
          </section>
        ))}
    </div>
  )
}

/** One of the player's games, opening onto both teams. */
function MatchRow({
  entry,
  group,
  scope,
  timezone,
  staticData,
}: {
  entry: MatchHistoryEntry
  group: string
  scope: Parameters<typeof ExpandableGameRow>[0]['scope']
  timezone: string
  staticData?: StaticData
}) {
  return (
    <ExpandableGameRow matchId={entry.matchId} group={group} scope={scope} className="h-[66px] gap-[22px]">
      <WhoCell
        championId={entry.championId}
        championName={entry.championName}
        title={entry.championName}
        detail={positionLabel(entry.teamPosition) ?? (entry.subteamPlacement ? `#${entry.subteamPlacement}` : '')}
        staticData={staticData}
        size={42}
      />
      <span className="w-[54px] shrink-0">
        <ResultPlate win={entry.win} remake={entry.remake} />
      </span>
      <span className="tnum w-[96px] shrink-0 text-right text-[16px] font-bold text-ink">
        {entry.kills} / {entry.deaths} / {entry.assists}
      </span>
      <span className="tnum hidden w-[80px] shrink-0 text-right text-[15px] font-medium text-ink-muted md:block">
        {entry.cs} CS
      </span>
      <span className="tnum hidden w-[60px] shrink-0 text-right text-[15px] font-medium text-ink-muted md:block">
        {duration(entry.gameDuration)}
      </span>
      <span className="tnum hidden w-[110px] shrink-0 text-right text-[15px] font-medium text-ink-muted sm:block">
        {shortDate(entry.gameCreation)}, {clockTime(entry.gameCreation, timezone)}
      </span>
    </ExpandableGameRow>
  )
}
