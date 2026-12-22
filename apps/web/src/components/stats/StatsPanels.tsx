import { useState } from 'react'
import { ChevronDownIcon, ChevronsUpDownIcon } from 'lucide-react'

import { ChampionIcon } from '@/components/ChampionIcon'
import type { ActivityDay, Board, DuoPair, GroupChampionPool, MemberTotals, StaticData, Title } from '@/lib/api'
import { calendarWeeks } from '@/lib/calendar'
import { profileIcon } from '@/lib/ddragon'
import { boardLeaders } from '@/lib/rails'
import { useSort } from '@/hooks/useSort'

export type MemberLookup = (slug: string) => { name: string; iconId: number | null }

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="panel px-5 py-4 text-[15px] text-ink-muted">{children}</p>
}

function MemberIcon({ slug, member, version, size = 32 }: { slug: string; member: MemberLookup; version?: string; size?: number }) {
  const src = profileIcon(version ?? null, member(slug).iconId)
  return src ? (
    <img src={src} alt="" aria-hidden width={size} height={size} className="shrink-0 rounded-[8px]" style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className="shrink-0 rounded-[8px] bg-line-strong" style={{ width: size, height: size }} />
  )
}

/** A board's unit, said once beside its name rather than on every line. */
const UNIT_WORDS: Record<string, string> = { '/min': 'per minute', '/game': 'per game' }

/** Every board, four to a row: five places each, the leader's figure heaviest. */
export function LeaderboardGrid({
  boards,
  totals,
  minimumGames,
  member,
  version,
}: {
  boards: Board[]
  totals: MemberTotals[]
  minimumGames: number
  member: MemberLookup
  version?: string
}) {
  if (boards.every((board) => board.entries.length === 0)) return <Empty>Nobody has played in this window yet.</Empty>
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-4 @[620px]:grid-cols-2 @[860px]:grid-cols-3 @[1120px]:grid-cols-4">
        {boards.map((board) => {
          const entries = boardLeaders(board, totals, minimumGames, 5)
          const percent = board.unit === '%' ? '%' : ''
          const unit = UNIT_WORDS[board.unit]
          return (
            <section key={board.key} aria-labelledby={`board-${board.key}`} className="panel min-w-0 px-4 pt-3 pb-1">
              <h2 id={`board-${board.key}`} className="flex min-h-7 items-baseline justify-between gap-3">
                <span className="text-[16px] font-bold text-ink">{board.label}</span>
                {unit && !board.label.endsWith(unit) && (
                  <span className="text-[13px] font-medium text-ink-muted">{unit}</span>
                )}
              </h2>
              {entries.length === 0 ? (
                <p className="py-3 text-[14px] font-medium text-ink-muted">Nobody has {minimumGames} games yet.</p>
              ) : (
                <ol className="divide-y divide-line">
                  {entries.map((entry, index) => (
                    <li key={entry.memberSlug} className="flex h-11 items-center gap-2.5">
                      <span className="tnum w-4 shrink-0 text-[14px] font-medium text-ink-muted">{index + 1}</span>
                      <MemberIcon slug={entry.memberSlug} member={member} version={version} size={26} />
                      <span className={`min-w-0 flex-1 truncate text-[15px] text-ink ${index === 0 ? 'font-bold' : 'font-medium'}`}>
                        {entry.displayName}
                      </span>
                      <span className={`tnum shrink-0 text-[15px] ${index === 0 ? 'font-bold text-ink' : 'font-medium text-ink-muted'}`}>
                        {entry.value}
                        {percent}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )
        })}
      </div>
      <p className="text-[14px] font-medium text-ink-muted">
        Rates and averages count players with at least {minimumGames} games in the period.
      </p>
    </div>
  )
}

/** Who holds each title, and by how much. */
export function TitlesTable({
  titles,
  minimumGames,
  member,
  version,
}: {
  titles: Title[]
  minimumGames: number
  member: MemberLookup
  version?: string
}) {
  if (titles.length === 0) return <Empty>Nobody has played {minimumGames} games in this window yet.</Empty>
  return (
    <section className="overflow-x-auto panel px-5 py-2.5">
      <div className="min-w-[560px]">
        <div className="flex h-7 items-center gap-5 text-[13px] font-medium text-ink-muted">
          <span className="w-[200px] shrink-0">Title</span>
          <span className="flex-1">Given for</span>
          <span className="w-[220px] shrink-0">Player</span>
          <span className="w-[160px] shrink-0" />
        </div>
        <div className="divide-y divide-line">
          {titles.map((title) => (
            <div key={title.key} className="flex h-16 items-center gap-5">
              <span className="w-[200px] shrink-0 truncate text-[17px] font-bold text-ink">{title.label}</span>
              <span className="flex-1 truncate text-[15px] font-medium text-ink-muted">{title.description}</span>
              <span className="flex w-[220px] shrink-0 items-center gap-2.5">
                <MemberIcon slug={title.memberSlug} member={member} version={version} size={34} />
                <span className="truncate text-[15px] font-semibold text-ink">{title.displayName}</span>
              </span>
              <span className="tnum w-[160px] shrink-0 text-right text-[17px] font-bold whitespace-nowrap text-ink">{title.detail}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

type DuoRow = DuoPair & { lift: number }
const DUO_PREVIEW = 12

/** Each pair's win rate together against what the two of them do apart. */
export function DuosTable({ pairs, member, version }: { pairs: DuoPair[]; member: MemberLookup; version?: string }) {
  const rows: DuoRow[] = pairs.map((pair) => ({
    ...pair,
    lift: Math.round(pair.winRate - (pair.soloWinRateA + pair.soloWinRateB) / 2),
  }))
  const { sorted, key, direction, toggle } = useSort(rows, 'games')
  const [all, setAll] = useState(false)
  const shown = all ? sorted : sorted.slice(0, DUO_PREVIEW)

  if (rows.length === 0) return <Empty>No pair has three games together yet.</Empty>

  const head = (column: keyof DuoRow, label: string, width: string) => {
    const active = key === column
    const Icon = active ? ChevronDownIcon : ChevronsUpDownIcon
    return (
      <button
        type="button"
        onClick={() => toggle(column)}
        className={`flex shrink-0 items-center justify-end gap-[5px] text-[13px] ${width} ${
          active ? 'font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
        }`}
      >
        {label}
        <Icon className={`size-3.5 ${active && direction === 'asc' ? 'rotate-180' : ''}`} aria-hidden />
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-2.5">
      <section className="overflow-x-auto panel px-5 pt-2.5 pb-2">
        <div className="min-w-[640px]">
          <div className="flex h-7 items-center gap-5">
            <span className="flex-1 text-[13px] font-medium text-ink-muted">Pair</span>
            {head('games', 'Games', 'w-[80px]')}
            {head('winRate', 'Win rate together', 'w-[140px]')}
            <span className="w-[150px] shrink-0 text-right text-[13px] font-medium text-ink-muted">Win rate apart</span>
            {head('lift', 'Difference', 'w-[110px]')}
          </div>
          <div className="divide-y divide-line">
            {shown.map((pair) => (
              <div key={`${pair.a}-${pair.b}`} className="flex h-[58px] items-center gap-5">
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <MemberIcon slug={pair.a} member={member} version={version} />
                  <MemberIcon slug={pair.b} member={member} version={version} />
                  <span className="truncate text-[15px] font-semibold text-ink">
                    {member(pair.a).name} and {member(pair.b).name}
                  </span>
                </span>
                <span className="tnum w-[80px] shrink-0 text-right text-[15px] font-bold text-ink">{pair.games}</span>
                <span className="tnum w-[140px] shrink-0 text-right text-[15px] font-semibold text-ink">
                  {Math.round(pair.winRate)}%
                </span>
                <span className="tnum w-[150px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                  {Math.round(pair.soloWinRateA)}% and {Math.round(pair.soloWinRateB)}%
                </span>
                <span
                  className={`tnum w-[110px] shrink-0 text-right text-[15px] font-bold ${
                    pair.lift > 0 ? 'text-win' : pair.lift < 0 ? 'text-loss' : 'text-ink-muted'
                  }`}
                >
                  {pair.lift > 0 ? '+' : pair.lift < 0 ? '−' : ''}
                  {Math.abs(pair.lift)}
                </span>
              </div>
            ))}
          </div>
          {sorted.length > shown.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="flex h-10 items-center gap-2 border-t border-line text-[15px] font-semibold text-link hover:text-ink"
            >
              Show all {sorted.length} pairs
              <ChevronDownIcon className="size-[17px]" aria-hidden />
            </button>
          )}
        </div>
      </section>
      <p className="text-[14px] font-medium text-ink-muted">Pairs with at least 3 games together.</p>
    </div>
  )
}

/** The group's ten most played champions, then the ones nobody touched. */
export function GroupChampions({ pool, staticData }: { pool: GroupChampionPool; staticData?: StaticData }) {
  const top = pool.champions.slice(0, 10)
  const { sorted, key, direction, toggle } = useSort(top, 'games')
  const most = Math.max(1, ...top.map((champion) => champion.games))

  const head = (column: 'games' | 'winRate', label: string, className: string) => {
    const active = key === column
    const Icon = active ? ChevronDownIcon : ChevronsUpDownIcon
    return (
      <button
        type="button"
        onClick={() => toggle(column)}
        className={`flex shrink-0 items-center gap-[5px] text-[13px] ${className} ${
          active ? 'font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
        }`}
      >
        {label}
        <Icon className={`size-3.5 ${active && direction === 'asc' ? 'rotate-180' : ''}`} aria-hidden />
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-[18px]">
      {top.length === 0 ? (
        <Empty>No champion played in this queue yet.</Empty>
      ) : (
        <section className="overflow-x-auto panel px-5 py-2.5">
          <div className="min-w-[680px]">
            <div className="flex h-7 items-center gap-5">
              <span className="w-[190px] shrink-0 text-[13px] font-medium text-ink-muted">10 most played</span>
              {head('games', 'Games', 'w-[300px]')}
              {head('winRate', 'Win rate', 'w-[80px] justify-end')}
              <span className="flex-1 text-[13px] font-medium text-ink-muted">Main players</span>
            </div>
            <div className="divide-y divide-line">
              {sorted.map((champion) => (
                <div key={champion.championId} className="flex h-[58px] items-center gap-5">
                  <span className="flex w-[190px] shrink-0 items-center gap-2.5">
                    <ChampionIcon
                      championId={champion.championId}
                      championName={champion.championName}
                      staticData={staticData}
                      size={38}
                      className="!rounded-[10px]"
                    />
                    <span className="truncate text-[15px] font-semibold text-ink">{champion.championName}</span>
                  </span>
                  <span className="flex w-[300px] shrink-0 items-center gap-2.5">
                    <span className="tnum w-9 shrink-0 text-[15px] font-bold text-ink">{champion.games}</span>
                    <span
                      aria-hidden
                      className="h-2 rounded-[3px] bg-accent"
                      style={{ width: `${Math.max(2, (champion.games / most) * 210)}px` }}
                    />
                  </span>
                  <span className="tnum w-[80px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                    {Math.round(champion.winRate)}%
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink-muted">
                    {champion.players
                      .slice(0, 3)
                      .map((player) => `${player.displayName} ${player.games}`)
                      .join(', ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3.5 panel px-5 py-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[19px] font-bold text-ink">
            {pool.untouched.length === 0 ? 'Every champion played' : `${pool.untouched.length} never picked`}
          </h2>
          <span className="text-[14px] font-medium text-ink-muted">
            {pool.played} of {pool.available} champions played
          </span>
        </div>
        {pool.untouched.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-[26px] gap-y-3">
            {pool.untouched.map((champion) => (
              <span key={champion.championId} className="flex items-center gap-2.5">
                <ChampionIcon
                  championId={champion.championId}
                  championName={champion.championName}
                  staticData={staticData}
                  size={36}
                  className="!rounded-[9px]"
                />
                <span className="text-[15px] font-medium text-ink">{champion.championName}</span>
              </span>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

const LEVEL_COLOURS = ['#232838', '#3d4474', '#6570b4', '#8e9bff', '#d5daff']
const WEEKDAYS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun']

/** A year of games, a square a day, then the last seven days as bars. */
export function ActivityPanels({ days, today }: { days: ActivityDay[]; today: string }) {
  const weeks = calendarWeeks(days, today)
  const firstShown = weeks[0].cells.find(Boolean)?.date ?? today
  const yearTotal = days.filter((day) => day.date >= firstShown && day.date <= today).reduce((sum, day) => sum + day.games, 0)

  const byDate = new Map(days.map((day) => [day.date, day]))
  const lastWeek = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${today}T12:00:00Z`)
    date.setUTCDate(date.getUTCDate() - (6 - index))
    const key = date.toISOString().slice(0, 10)
    const day = byDate.get(key)
    return {
      key,
      label: date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
      games: day?.games ?? 0,
      wins: day?.wins ?? 0,
    }
  })
  const weekTotal = lastWeek.reduce((sum, day) => sum + day.games, 0)
  const busiest = Math.max(1, ...lastWeek.map((day) => day.games))

  return (
    <div className="flex flex-col gap-[18px]">
      <section className="flex flex-col gap-4 panel px-5 py-[18px]">
        <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">
          {yearTotal.toLocaleString('en-GB')} games in a year
        </h2>
        <div className="overflow-x-auto">
          <div
            className="grid min-w-[760px] gap-[3px] sm:gap-1"
            style={{ gridTemplateColumns: `40px repeat(${weeks.length}, minmax(0, 1fr))` }}
          >
            <span />
            {weeks.map((week, index) => (
              <span key={index} className="h-5 overflow-visible text-[13px] font-medium whitespace-nowrap text-ink-muted">
                {week.month}
              </span>
            ))}
            {WEEKDAYS.map((weekday, row) => (
              <Row key={row} weekday={weekday} cells={weeks.map((week) => week.cells[row])} />
            ))}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 text-[13px] font-medium text-ink-muted">
          0
          {LEVEL_COLOURS.map((colour) => (
            <span key={colour} aria-hidden className="size-4 rounded-[4px]" style={{ backgroundColor: colour }} />
          ))}
          50 or more a day
        </div>
      </section>

      <section className="flex flex-col gap-[18px] panel px-5 py-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[19px] font-bold text-ink">{weekTotal.toLocaleString('en-GB')} games in the last 7 days</h2>
          <span className="flex items-center gap-2 text-[14px] font-medium text-ink-muted">
            <span aria-hidden className="size-3 rounded-[3px] bg-accent" />
            Won
            <span aria-hidden className="ml-1.5 size-3 rounded-[3px] bg-line-strong" />
            Lost
          </span>
        </div>
        <div className="flex h-[190px] items-end gap-3 sm:gap-10">
          {lastWeek.map((day) => (
            <div key={day.key} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="tnum text-[16px] font-bold text-ink">{day.games}</span>
                <span className="hidden text-[14px] font-medium text-ink-muted sm:inline">{day.wins} won</span>
              </span>
              <span className="flex flex-col gap-0.5" aria-label={`${day.games} games, ${day.wins} won`} role="img">
                {day.games > day.wins && (
                  <span
                    className="rounded-[4px] bg-line-strong"
                    style={{ height: `${((day.games - day.wins) / busiest) * 120}px` }}
                  />
                )}
                {day.wins > 0 && (
                  <span className="rounded-[4px] bg-accent" style={{ height: `${(day.wins / busiest) * 120}px` }} />
                )}
              </span>
              <span className="text-[14px] font-medium text-ink-muted">{day.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function Row({ weekday, cells }: { weekday: string; cells: ({ date: string; games: number; level: number } | null)[] }) {
  return (
    <>
      <span className="flex items-center text-[13px] font-medium text-ink-muted">{weekday}</span>
      {cells.map((cell, index) =>
        cell ? (
          <span
            key={cell.date}
            title={`${cell.games} ${cell.games === 1 ? 'game' : 'games'} on ${new Date(`${cell.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`}
            className="aspect-square w-full max-w-4 self-center rounded-[3px] sm:rounded-[4px]"
            style={{ backgroundColor: LEVEL_COLOURS[cell.level] }}
          />
        ) : (
          <span key={`empty-${index}`} />
        ),
      )}
    </>
  )
}
