import { createFileRoute, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'

import { useShellTools } from '@/components/layout/shell'
import { Reveal } from '@/components/Reveal'
import { DayGameRow } from '@/components/GameRow'
import { todayIn } from '@/lib/calendar'
import { BestGame, DayStandingsPanel, LanRoadPanel, bestGame } from '@/components/today/TodayPanels'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type LesBoard } from '@/lib/api'
import { dayStandings } from '@/lib/day'
import { useStaticData } from '@/lib/ddragon'
import { signed } from '@/lib/ladder'

/** Enough to show what kind of day it was without scrolling past it. */
const FEED_PREVIEW = 5

/** The day shown lives in the URL, so a past day can be linked to. */
export const Route = createFileRoute('/$group/')({
  validateSearch: (search: Record<string, unknown>): { day?: string } =>
    typeof search.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.day) ? { day: search.day } : {},
  component: Dashboard,
})

function shiftDate(date: string, days: number): string {
  const shifted = new Date(`${date}T12:00:00Z`)
  shifted.setUTCDate(shifted.getUTCDate() + days)
  return shifted.toISOString().slice(0, 10)
}

function Dashboard() {
  const { group } = useParams({ from: '/$group/' })
  const { scope } = useSearch({ from: '/$group' })
  const { day } = Route.useSearch()
  const navigate = useNavigate({ from: '/$group/' })
  const setDate = (next: string | null) =>
    navigate({ search: (prev) => ({ ...prev, day: next ?? undefined }), replace: true })

  const { data: staticData } = useStaticData()
  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })

  const timezone = overview?.timezone ?? 'Europe/Paris'
  const today = todayIn(timezone)
  const selected = day && day < today ? day : today

  const { data: feed, isPending: feedPending } = useQuery({
    queryKey: ['feed', group, selected, scope],
    queryFn: () => api.feed(group, { date: selected, scope }),
    // Matches land within a minute of a game ending, so refresh at that pace.
    refetchInterval: selected === today ? 60_000 : false,
  })

  /*
   * A busy evening runs to thirty near-identical rows, which buries everything
   * under them. The day's shape is above; the rest is one click away.
   */
  const [expandedDay, setExpandedDay] = useState<string | null>(null)
  const showAll = expandedDay === `${selected}:${scope}`
  // One row per player per game, newest first.
  const rows = (feed?.matches ?? []).flatMap((match) => match.members.map((member) => ({ match, member })))
  const shown = showAll ? rows : rows.slice(0, FEED_PREVIEW)
  const hidden = rows.length - shown.length

  const standings = useMemo(() => dayStandings(feed?.matches ?? [], feed?.lp), [feed?.matches, feed?.lp])
  // Only who played: a decaying account nobody touched is not part of the day.
  const dayLp = feed?.lp ? standings.reduce((sum, standing) => sum + (standing.lp ?? 0), 0) : null
  const best = useMemo(() => bestGame(feed?.matches ?? []), [feed?.matches])
  const totals = feed?.totals

  // Same keys as the LAN pages.
  const { data: insalan } = useQuery({
    queryKey: ['lan-event', group, 'insalan'],
    queryFn: () => api.lanEvent(group, 'insalan'),
  })
  const { data: les } = useQuery({ queryKey: ['lan-event', group, 'les'], queryFn: () => api.lanEvent(group, 'les') })
  const roads = [insalan, les].filter((board): board is LesBoard => Boolean(board && !board.event.finished))

  const shell = useShellTools()

  const summary = totals
    ? totals.games === 0
      ? selected === today
        ? 'Nobody has played yet today.'
        : 'Nobody played that day.'
      : [
          `${totals.games} ${totals.games === 1 ? 'game' : 'games'} on ${totals.championsPlayed} ${
            totals.championsPlayed === 1 ? 'champion' : 'champions'
          }`,
          `${totals.wins} won`,
          `${totals.losses} lost`,
          ...(totals.remakes ? [`${totals.remakes} remade`] : []),
          ...(dayLp !== null ? [`${signed(dayLp)} LP`] : []),
        ].join(', ')
    : null

  return (
    <div className="grid gap-7 min-[1200px]:-mr-7 min-[1200px]:-mb-7 min-[1200px]:grid-cols-[minmax(0,1fr)_312px]">
      <div className="flex min-w-0 flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[28px] leading-tight font-bold text-ink">{dayTitle(selected)}</h1>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() => setDate(shiftDate(selected, -1))}
                className="tap flex size-10 items-center justify-center rounded-[8px] bg-panel text-ink hover:bg-panel-raised"
              >
                <ChevronLeftIcon className="size-[18px]" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Next day"
                disabled={selected >= today}
                onClick={() => {
                  const next = shiftDate(selected, 1)
                  setDate(next >= today ? null : next)
                }}
                className="tap flex size-10 items-center justify-center rounded-[8px] bg-panel text-ink hover:bg-panel-raised disabled:opacity-45 disabled:hover:bg-panel"
              >
                <ChevronRightIcon className="size-[18px]" aria-hidden />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            {shell?.queue}
            <span className="hidden min-[900px]:contents min-[1200px]:hidden">{shell?.search}</span>
          </div>
        </header>

        {summary && <p className="text-[16px] font-medium text-ink-muted">{summary}</p>}

        {best && (
          <BestGame
            match={best.match}
            member={best.member}
            staticData={staticData}
            lp={feed?.lp ? (feed.lp[best.member.memberSlug] ?? 0) : null}
          />
        )}

        {feedPending ? (
          <Skeleton className="h-[360px] rounded-[12px]" />
        ) : rows.length > 0 ? (
          <section aria-label="Games" className="rounded-[12px] bg-panel pt-1 pr-[18px] pb-1.5 pl-4">
            <Reveal token={`${selected}:${scope}`} className="divide-y divide-line">
              {shown.map(({ match, member }) => (
                <DayGameRow
                  key={`${match.matchId}:${member.memberSlug}`}
                  match={match}
                  member={member}
                  staticData={staticData}
                  group={group}
                  scope={scope}
                  timezone={timezone}
                />
              ))}
            </Reveal>
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setExpandedDay(`${selected}:${scope}`)}
                className="flex h-10 items-center gap-2 text-[15px] font-semibold text-link hover:text-ink"
              >
                Show {hidden} more {hidden === 1 ? 'game' : 'games'}
                <ChevronDownIcon className="size-[17px]" aria-hidden />
              </button>
            )}
          </section>
        ) : null}

        {rows.length > 0 && <p className="text-[13px] font-medium text-ink-muted">Times in {timezone}</p>}
      </div>

      <aside className="flex flex-col gap-7 rounded-[12px] bg-panel p-6 min-[1200px]:-mt-7 min-[1200px]:min-h-[calc(100vh-0px)] min-[1200px]:rounded-none min-[1200px]:py-7 min-[1200px]:pr-7 min-[1200px]:pl-6">
        <div className="hidden min-[1200px]:block [&>button]:w-full [&>button]:bg-panel-raised">{shell?.search}</div>
        <DayStandingsPanel standings={standings} group={group} scope={scope} staticData={staticData} />
        {roads.map((board) => (
          <div key={board.event.key} className="flex flex-col gap-7">
            <hr className="border-line" />
            <LanRoadPanel board={board} group={group} scope={scope} />
          </div>
        ))}
      </aside>
    </div>
  )
}

/** "Tuesday 15 December", for a date written 2026-12-15. */
function dayTitle(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}
