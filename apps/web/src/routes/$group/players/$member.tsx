import { createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { PLATFORM_SHORT, SCOPE_LABELS, type Platform } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import { CountUp } from '@/components/CountUp'
import { LiveGameCard } from '@/components/LiveGameCard'
import { MatchHistoryRow } from '@/components/MatchHistoryRow'
import { PlayerBanner } from '@/components/PlayerBanner'
import { ProfileCard } from '@/components/ProfileCard'
import { RankPanel } from '@/components/RankPanel'
import { Reveal } from '@/components/Reveal'
import { SortableHead } from '@/components/SortableHead'
import { StatTile } from '@/components/StatTile'
import { TwitchLink } from '@/components/TwitchLink'
import { ChampionBars } from '@/components/charts/ChampionBars'
import { LpCurve } from '@/components/charts/LpCurve'
import { ProfileRadar } from '@/components/charts/ProfileRadar'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useSort } from '@/hooks/useSort'
import { InhouseRecord } from '@/components/customs/InhouseRecord'
import { api, type ChampionPoolEntry } from '@/lib/api'
import { CUSTOM_SCOPE, inhouseRecordOf } from '@/lib/customs'
import { useStaticData } from '@/lib/ddragon'
import { memberColor, memberHex, tierColor, timeAgo } from '@/lib/format'

/*
 * "All" is every snapshot we hold, not a season: rank has only been recorded
 * since we started polling, and Riot publishes no history to backfill it with.
 */
const LP_WINDOWS = [
  { label: '7d', days: 7 },
  { label: '30d', days: 30 },
  { label: 'All', days: null },
] as const

export const Route = createFileRoute('/$group/players/$member')({ component: MemberPage })

function MemberPage() {
  const { group, member: memberSlug } = useParams({ from: '/$group/players/$member' })
  const { scope } = useSearch({ from: '/$group' })
  const [lpWindow, setLpWindow] = useState<number | null>(null)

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
  const { data: cardStats } = useQuery({
    queryKey: ['profile-card', memberSlug, scope],
    queryFn: () => api.profileCard(memberSlug, { scope }),
  })
  const { data: ladder } = useQuery({
    queryKey: ['ladder', memberSlug],
    queryFn: () => api.ladder(memberSlug),
    // Three whole apex leagues sit behind this; the server caches it hourly.
    staleTime: 30 * 60_000,
  })
  // Same key as the group layout, which keeps it fresh: this only reads it.
  const { data: live } = useQuery({
    queryKey: ['live', group],
    queryFn: () => api.live(group),
    refetchInterval: 20_000,
  })

  const { data: boards } = useQuery({
    queryKey: ['leaderboards', group, 'all', scope],
    queryFn: () => api.leaderboards(group, { period: 'all', scope }),
  })

  // Same key as the Customs page, so coming from it costs nothing.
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

  const liveGame = live?.games.find((game) =>
    game.participants.some((participant) => participant.memberSlug === memberSlug)
  )

  const rosterEntry = overview?.members.find((entry) => entry.slug === memberSlug)
  const rosterIndex = overview?.members.findIndex((entry) => entry.slug === memberSlug) ?? 0
  const totals = boards?.totals.find((entry) => entry.memberSlug === memberSlug)
  const accent = memberColor(rosterEntry?.accentColor ?? null, rosterIndex)
  // ECharts paints to canvas and cannot read a CSS variable.
  const accentHex = memberHex(rosterEntry?.accentColor ?? null, rosterIndex)
  const account = profile?.accounts[0]
  const solo = rosterEntry?.ranks.find((rank) => rank.queueType === 'RANKED_SOLO_5x5')
  const syncing = profile?.accounts.some((entry) => entry.backfillState !== 'done')
  // Highest standing across every snapshot we hold, which is all the history
  // that exists - Riot publishes none retroactively.
  const peakLp = (lp?.points ?? []).reduce<number | null>(
    (best, point) => (best === null || point.leaguePoints > best ? point.leaguePoints : best),
    null
  )

  // Filtered to customs, the page leads with the inhouse record and keeps ranked for later.
  const customs = scope === CUSTOM_SCOPE
  const inhouse = standings ? inhouseRecordOf(standings.standings, memberSlug) : null

  const lpCard = (
    <Card>
      <CardHeader className="flex-row items-baseline justify-between gap-3 space-y-0">
        <CardTitle className="text-[13px]">Ranked solo over time</CardTitle>
        <div className="flex gap-1 text-[11px]">
          {LP_WINDOWS.map((entry) => (
            <button
              key={entry.label}
              type="button"
              onClick={() => setLpWindow(entry.days)}
              aria-pressed={lpWindow === entry.days}
              className={`rounded-[4px] px-2 py-1 transition-colors ${
                lpWindow === entry.days
                  ? 'bg-accent text-on-accent'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {ladder?.position && (
          <div className="text-right">
            <div className="display tnum text-[15px] font-semibold text-ink">
              #{ladder.position.toLocaleString('en-GB')}{' '}
              <span className="text-[12px] text-ink-muted">
                {PLATFORM_SHORT[ladder.platform as Platform] ?? ladder.platform}
              </span>
            </div>
            {/*
              The position is exact and matches Riot's own client. The
              apex population is not stated: the three leagues come back
              as 300 + 700 + exactly 10 000, which reads as Riot
              truncating the Master league rather than as its real size.
            */}
            <div className="text-[11px] text-ink-dim">Master+ ladder</div>
          </div>
        )}
      </CardHeader>
      <CardContent>
        <LpCurve points={lp?.points ?? []} queueLabel="Ranked solo" days={lpWindow} />
      </CardContent>
    </Card>
  )

  return (
    /*
     * The page takes the colour of the standing it is about: froslass violet,
     * Azizes blue, LORIS green. Every panel below washes with it, which is how
     * dpm gives each profile a look of its own rather than one dark template
     * with a different name on it.
     */
    <div
      className="space-y-6"
      style={{ '--tint': tierColor(solo?.tier) } as CSSProperties}
    >
      {/*
        Above the banner, where a game in progress is the first thing to see.
        It is the same card as the live rail's, so it folds out into both
        line-ups; the player's own name is not a link back to this page.
      */}
      {liveGame && (
        <LiveGameCard
          game={liveGame}
          staticData={staticData}
          queueLabel={staticData?.queues?.[String(liveGame.queueId)]?.description ?? liveGame.gameMode}
          destination={{ group, scope, exceptSlug: memberSlug }}
        />
      )}

      {isPending ? (
        <Skeleton className="h-[126px] rounded-[10px]" />
      ) : (
        <PlayerBanner
          name={profile?.displayName ?? memberSlug}
          subtitle={[
            profile?.accounts.map((entry) => entry.riotId).join(' · '),
            account?.summonerLevel ? `level ${account.summonerLevel}` : null,
            solo ? `${solo.tier} ${solo.rank} · ${solo.leaguePoints} LP` : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          figure={
            rosterEntry ? <CountUp value={rosterEntry.totals.winRate} decimals={1} suffix="%" /> : '—'
          }
          /*
           * Riot marks any podium finish as a win in Arena, so calling that a
           * win rate overstates it threefold - Nøah reads 73.7% there and takes
           * first in 18.1% of his games.
           */
          figureCaption={scope === 'arena' ? 'podium rate' : undefined}
          figureLabel={`${rosterEntry?.totals.games ?? 0} games · ${SCOPE_LABELS[scope]}`}
          profileIconId={account?.profileIconId ?? null}
          championId={pool?.entries[0]?.championId}
          staticData={staticData}
          accent={accent}
          live={liveGame !== undefined}
        >
          {profile?.twitchLogin && <TwitchLink login={profile.twitchLogin} />}
        </PlayerBanner>
      )}

      {syncing && (
        <p className="border-l-2 border-accent bg-panel px-4 py-2 text-[12px] text-ink-muted">
          Still pulling history from Riot. Numbers below will keep growing.
        </p>
      )}

      <Reveal token={scope} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatTile
          label="KDA"
          value={totals ? <CountUp value={totals.kda} decimals={2} /> : '—'}
          detail={totals ? `${totals.kills}/${totals.deaths}/${totals.assists}` : undefined}
        />
        {scope === 'arena' ? (
          <StatTile
            label="First places"
            value={totals ? <CountUp value={totals.firstPlaces} /> : '—'}
            detail={
              totals && totals.games > 0
                ? `${Math.round((totals.firstPlaces / totals.games) * 1000) / 10}% of games`
                : undefined
            }
            tone="win"
          />
        ) : (
          <StatTile
            label="CS per minute"
            value={totals ? <CountUp value={totals.csPerMinute} decimals={1} /> : '—'}
          />
        )}
        <StatTile
          label="Champion pool"
          value={pool ? <CountUp value={pool.played} /> : '—'}
          detail={pool ? `of ${pool.available}` : undefined}
          tone="accent"
        />
        <StatTile
          label="Most played"
          value={pool?.entries[0]?.championName ?? '—'}
          detail={pool?.entries[0] ? `${pool.entries[0].games} games` : undefined}
        />
      </Reveal>

      <Tabs defaultValue="overview">
        <TabsList className="h-auto w-full flex-wrap gap-1.5 rounded-[6px] bg-panel p-1.5">
          {[
            ['overview', 'Overview'],
            ['champions', 'Champions'],
            ['history', 'Match history'],
          ].map(([value, label]) => (
            <TabsTrigger
              key={value}
              value={value}
              className="flex-1 rounded-[4px] py-2 text-[14px] text-ink-muted data-[state=active]:bg-accent data-[state=active]:text-on-accent dark:data-[state=active]:bg-accent dark:data-[state=active]:text-on-accent"
            >
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          {customs ? (
            <InhouseRecord record={inhouse} />
          ) : (
            rosterEntry && <RankPanel ranks={rosterEntry.ranks} points={lp?.points ?? []} />
          )}

          {/* Sized on the column it sits in, not the window: beside two rails, a wide screen is a narrow page. */}
          <div className="@container">
          <div className="grid gap-4 @[600px]:grid-cols-[300px_minmax(0,1fr)]">
            {totals && cardStats && (
              <ProfileCard
                className="mx-auto aspect-[5/7] w-full max-w-[380px] @[600px]:max-w-none @[600px]:aspect-auto @[600px]:h-full @[600px]:min-h-[460px]"
                name={profile?.displayName ?? memberSlug}
                tagLine={account?.riotId.split('#')[1] ?? null}
                rank={solo ?? null}
                ladder={ladder}
                peakLp={peakLp}
                totals={totals}
                card={cardStats}
                pool={pool}
                staticData={staticData}
                scopeLabel={SCOPE_LABELS[scope]}
              />
            )}

            <div className="grid content-start gap-4">
            {!customs && lpCard}

            <Card>
              <CardHeader>
                <CardTitle className="text-[13px]">Shape against the group</CardTitle>
              </CardHeader>
              <CardContent>
                {totals && boards ? (
                  <ProfileRadar member={totals} roster={boards.totals} color={accentHex} />
                ) : (
                  <p className="px-4 py-6 text-center text-[12px] text-ink-muted">
                    Not enough games yet.
                  </p>
                )}
              </CardContent>
            </Card>
            </div>
          </div>
          </div>

          {/* Ranked standing still matters, just not first, when the page is about customs. */}
          {customs && rosterEntry && (
            <RankPanel ranks={rosterEntry.ranks} points={lp?.points ?? []} />
          )}
          {customs && lpCard}
        </TabsContent>

        <TabsContent value="champions" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-[13px]">Most played</CardTitle>
            </CardHeader>
            <CardContent>
              {pool && pool.entries.length > 0 && <ChampionBars entries={pool.entries} />}
            </CardContent>
          </Card>

          <ChampionTable entries={pool?.entries ?? []} staticData={staticData} />
        </TabsContent>

        <TabsContent value="history" className="space-y-px">
          {history.data?.pages
            .flatMap((page) => page.entries)
            .map((entry) => (
              <MatchHistoryRow
                key={entry.matchId}
                entry={entry}
                staticData={staticData}
                groupSlug={group}
                scope={scope}
              />
            ))}

          {history.isPending && <Skeleton className="h-48 w-full" />}

          {history.hasNextPage && (
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => history.fetchNextPage()}
              disabled={history.isFetchingNextPage}
            >
              {history.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </Button>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ChampionTable({
  entries,
  staticData,
}: {
  entries: ChampionPoolEntry[]
  staticData: ReturnType<typeof useStaticData>['data']
}) {
  const { sorted, key, direction, toggle } = useSort(entries, 'games')

  return (
    <Card>
      <CardContent className="overflow-x-auto p-0">
        <Table className="min-w-[560px]">
          <TableHeader>
            <TableRow>
              <SortableHead column="championName" activeKey={key} direction={direction} onSort={toggle}>
                Champion
              </SortableHead>
              <SortableHead column="games" activeKey={key} direction={direction} onSort={toggle} align="right">
                Games
              </SortableHead>
              <SortableHead column="winRate" activeKey={key} direction={direction} onSort={toggle} align="right">
                Win rate
              </SortableHead>
              <SortableHead column="kda" activeKey={key} direction={direction} onSort={toggle} align="right">
                KDA
              </SortableHead>
              <SortableHead column="csPerMinute" activeKey={key} direction={direction} onSort={toggle} align="right">
                CS/min
              </SortableHead>
              <SortableHead column="lastPlayedAt" activeKey={key} direction={direction} onSort={toggle} align="right">
                Last
              </SortableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {sorted.slice(0, 25).map((entry) => (
              <TableRow key={entry.championId}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <ChampionIcon
                      championId={entry.championId}
                      championName={entry.championName}
                      staticData={staticData}
                      size={22}
                    />
                    <span className="text-ink">{entry.championName}</span>
                  </div>
                </TableCell>
                <TableCell className="tnum text-right text-ink-muted">{entry.games}</TableCell>
                <TableCell>
                  {/* A win rate is a proportion, so the bar carries it and the
                      number only has to be read when you want the decimal. */}
                  <div className="flex items-center justify-end gap-2.5">
                    <div
                      className="hidden h-1 w-16 overflow-hidden rounded-[2px] bg-line-strong sm:block"
                      role="img"
                      aria-label={`${entry.winRate}% win rate`}
                    >
                      <div
                        className={`h-full ${entry.winRate >= 50 ? 'bg-win' : 'bg-loss'}`}
                        style={{ width: `${Math.min(entry.winRate, 100)}%` }}
                      />
                    </div>
                    <span
                      className={`tnum w-12 text-right ${
                        entry.winRate >= 50 ? 'text-win' : 'text-loss'
                      }`}
                    >
                      {entry.winRate}%
                    </span>
                  </div>
                </TableCell>
                <TableCell className="tnum text-right text-ink-muted">{entry.kda}</TableCell>
                <TableCell className="tnum text-right text-ink-muted">{entry.csPerMinute}</TableCell>
                <TableCell className="text-right text-ink-dim">
                  {timeAgo(entry.lastPlayedAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
