import { Link } from '@tanstack/react-router'
import type { QueueScope } from '@pasen/shared'
import { ChevronDownIcon, ChevronsUpDownIcon, Columns3Icon } from 'lucide-react'
import { useState } from 'react'

import { ChampionIcon } from '@/components/ChampionIcon'
import { useSort } from '@/hooks/useSort'
import type { CustomDashboard, CustomIdentity, CustomStandings, StaticData } from '@/lib/api'
import { CUSTOM_SCOPE } from '@/lib/customs'
import { profileIcon } from '@/lib/ddragon'
import { duration } from '@/lib/format'

const MULTIKILLS: Record<number, string> = { 2: 'Double', 3: 'Triple', 4: 'Quadra', 5: 'Penta' }
const RECORD_LABELS = { kills: 'Most kills', assists: 'Most assists', deaths: 'Most deaths', cs: 'Most CS' } as const
const PLAYER_PREVIEW = 12
const CHAMPION_PREVIEW = 6

/** The icon a member chose in game, or a blank tile for a friend off the roster. */
export type IconOf = (memberSlug: string | null) => number | null

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">{children}</p>
}

/** A member links to their page, on their customs; a friend off the roster is just a name. */
function Who({ who, group, className = '' }: { who: CustomIdentity; group: string; className?: string }) {
  if (!who.memberSlug) return <span className={`truncate ${className}`}>{who.name}</span>
  return (
    <Link
      to="/$group/players/$member"
      params={{ group, member: who.memberSlug }}
      search={{ scope: CUSTOM_SCOPE }}
      className={`truncate hover:text-link ${className}`}
    >
      {who.name}
    </Link>
  )
}

function ShowMore({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-10 items-center gap-2 text-[15px] font-semibold text-link hover:text-ink"
    >
      {children}
      <ChevronDownIcon className="size-[17px]" aria-hidden />
    </button>
  )
}

type PlayerRow = CustomDashboard['players'][number] & { wins: number; losses: number; winRate: number }

/** Every inhouse player by wins, with the rest of their numbers a click away; then the best pairs. */
export function CustomPlayers({
  dashboard,
  standings,
  group,
  iconOf,
  version,
}: {
  dashboard: CustomDashboard
  standings: CustomStandings
  group: string
  iconOf: IconOf
  version?: string
}) {
  const record = new Map(standings.standings.map((row) => [row.key, row]))
  const rows: PlayerRow[] = dashboard.players.map((line) => {
    const standing = record.get(line.key)
    return { ...line, wins: standing?.wins ?? 0, losses: standing?.losses ?? 0, winRate: standing?.winRate ?? 0 }
  })
  const { sorted, key, direction, toggle } = useSort(rows, 'wins')
  const [all, setAll] = useState(false)
  const [wide, setWide] = useState(false)
  const shown = all ? sorted : sorted.slice(0, PLAYER_PREVIEW)
  const duos = [...dashboard.duos].sort((a, b) => b.wins - a.wins || b.winRate - a.winRate).slice(0, 5)

  if (rows.length === 0) {
    return <Empty>Stats start with the first custom that has at least two of you in it. Practice against bots is not counted.</Empty>
  }

  const head = (column: keyof PlayerRow, label: string, width: string) => {
    const active = key === column
    return (
      <button
        type="button"
        onClick={() => toggle(column)}
        className={`flex shrink-0 items-center justify-end gap-1 text-[13px] ${width} ${
          active ? 'font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
        }`}
      >
        {label}
        {active ? (
          <ChevronDownIcon className={`size-3.5 ${direction === 'asc' ? 'rotate-180' : ''}`} aria-hidden />
        ) : (
          <ChevronsUpDownIcon className="size-3.5" aria-hidden />
        )}
      </button>
    )
  }
  const extra: [keyof PlayerRow, string][] = [
    ['killsPerGame', 'Kills'],
    ['deathsPerGame', 'Deaths'],
    ['assistsPerGame', 'Assists'],
    ['csPerMinute', 'CS/min'],
    ['visionPerGame', 'Vision'],
    ['firstBloods', 'First bloods'],
    ['bestMultikill', 'Best'],
  ]

  return (
    <div className="flex flex-col gap-[18px] min-[1200px]:flex-row min-[1200px]:items-start">
      <section className="min-w-0 flex-1 overflow-x-auto rounded-[12px] bg-panel px-5 pt-2.5 pb-2">
        <div className={wide ? 'min-w-[1060px]' : 'min-w-[520px]'}>
          <div className="flex h-7 items-center gap-5">
            <span className="w-[22px] shrink-0" />
            <span className="flex-1 text-[13px] font-medium text-ink-muted">Player</span>
            {head('wins', 'Wins', 'w-[64px]')}
            {head('winRate', 'Win rate', 'w-[84px]')}
            {head('games', 'Games', 'w-[74px]')}
            {head('kda', 'KDA', 'w-[64px]')}
            {wide && extra.map(([column, label]) => <span key={column}>{head(column, label, 'w-[78px]')}</span>)}
          </div>
          <ol className="divide-y divide-line">
            {shown.map((row, index) => {
              const icon = profileIcon(version ?? null, iconOf(row.memberSlug))
              return (
                <li key={row.key} className="flex h-14 items-center gap-5">
                  <span className="tnum w-[22px] shrink-0 text-[15px] font-medium text-ink-muted">{index + 1}</span>
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    {icon ? (
                      <img src={icon} alt="" aria-hidden width={34} height={34} className="size-[34px] shrink-0 rounded-[9px]" />
                    ) : (
                      <span aria-hidden className="size-[34px] shrink-0 rounded-[9px] bg-line-strong" />
                    )}
                    <Who who={row} group={group} className="text-[15px] font-semibold text-ink" />
                  </span>
                  <span className="tnum w-[64px] shrink-0 text-right text-[15px] font-bold text-ink">{row.wins}</span>
                  <span className="tnum w-[84px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                    {row.wins + row.losses > 0 ? `${Math.round(row.winRate)}%` : '–'}
                  </span>
                  <span className="tnum w-[74px] shrink-0 text-right text-[15px] font-medium text-ink-muted">{row.games}</span>
                  <span className="tnum w-[64px] shrink-0 text-right text-[15px] font-medium text-ink-muted">{row.kda}</span>
                  {wide &&
                    extra.map(([column]) => (
                      <span key={column} className="tnum w-[78px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                        {column === 'bestMultikill'
                          ? (MULTIKILLS[row.bestMultikill] ?? '–')
                          : column === 'firstBloods'
                            ? row.firstBloods || '–'
                            : String(row[column])}
                      </span>
                    ))}
                </li>
              )
            })}
          </ol>
          <div className="flex h-11 items-center justify-between gap-4 border-t border-line">
            {sorted.length > shown.length ? (
              <ShowMore onClick={() => setAll(true)}>Show all {sorted.length} players</ShowMore>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setWide(!wide)}
              className="flex h-10 items-center gap-2 text-[15px] font-semibold text-link hover:text-ink"
            >
              {wide ? 'Fewer columns' : 'Add kills, deaths, CS and 4 more columns'}
              <Columns3Icon className="size-[17px]" aria-hidden />
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-[12px] bg-panel px-5 pt-[18px] pb-1.5 min-[1200px]:w-[360px] min-[1200px]:shrink-0">
        <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">Most wins together</h2>
        {duos.length === 0 ? (
          <p className="py-3 text-[15px] text-ink-muted">No pair has played two inhouses on the same side yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {duos.map((duo) => (
              <li key={`${duo.a.key}|${duo.b.key}`} className="flex h-[72px] items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col gap-0.5 text-[15px] font-semibold text-ink">
                  <Who who={duo.a} group={group} />
                  <span className="truncate">
                    and <Who who={duo.b} group={group} />
                  </span>
                </span>
                <span className="flex w-[90px] shrink-0 flex-col items-end gap-0.5">
                  <span className="tnum text-[15px] font-bold text-ink">
                    {duo.wins}W {duo.games - duo.wins}L
                  </span>
                  <span className="tnum text-[14px] font-medium text-ink-muted">{Math.round(duo.winRate)}%</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

/** The best single games, the most picked champions, and the totals. */
export function CustomRecords({
  dashboard,
  group,
  scope,
  staticData,
}: {
  dashboard: CustomDashboard
  group: string
  scope: QueueScope
  staticData?: StaticData
}) {
  const [allChampions, setAllChampions] = useState(false)
  const champions = allChampions ? dashboard.champions : dashboard.champions.slice(0, CHAMPION_PREVIEW)
  const { overview } = dashboard

  if (dashboard.counted === 0) {
    return <Empty>Records start with the first custom that has at least two of you in it.</Empty>
  }

  return (
    <div className="flex flex-col gap-[18px]">
      {dashboard.records.length > 0 && (
        <section className="overflow-x-auto rounded-[12px] bg-panel px-5 pt-4 pb-1.5">
          <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">Best single games</h2>
          <ul className="min-w-[600px] divide-y divide-line">
            {dashboard.records.map((record) => (
              <li key={record.kind} className="flex h-[62px] items-center gap-5">
                <span className="w-[160px] shrink-0 text-[15px] font-medium text-ink-muted">{RECORD_LABELS[record.kind]}</span>
                <span className="tnum w-[70px] shrink-0 text-[22px] font-bold text-ink">{record.value}</span>
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <ChampionIcon
                    championId={record.championId}
                    championName={record.championName}
                    staticData={staticData}
                    size={38}
                    className="!rounded-[10px]"
                  />
                  <span className="flex min-w-0 flex-col gap-px">
                    <Who who={record} group={group} className="text-[15px] font-semibold text-ink" />
                    <span className="truncate text-[13px] font-medium text-ink-muted">{record.championName}</span>
                  </span>
                </span>
                <Link
                  to="/$group/customs/$id"
                  params={{ group, id: String(record.gameId) }}
                  search={{ scope }}
                  className="w-[270px] shrink-0 truncate text-[15px] font-medium text-ink-muted hover:text-link"
                >
                  {record.gameLabel ?? 'See the game'}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-[18px] min-[1200px]:flex-row min-[1200px]:items-start">
        <section className="min-w-0 flex-1 overflow-x-auto rounded-[12px] bg-panel px-5 pt-4 pb-2">
          <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">Most picked champions</h2>
          {dashboard.champions.length === 0 ? (
            <p className="py-3 text-[15px] text-ink-muted">No champion has been picked twice yet.</p>
          ) : (
            <div className="min-w-[440px]">
              <div className="flex h-7 items-center gap-5 text-[13px] font-medium text-ink-muted">
                <span className="flex-1">Champion</span>
                <span className="w-[80px] shrink-0 text-right font-bold text-ink">Games</span>
                <span className="w-[90px] shrink-0 text-right">Win rate</span>
                <span className="w-[80px] shrink-0 text-right">Players</span>
              </div>
              <ul className="divide-y divide-line">
                {champions.map((champion) => (
                  <li key={champion.championId} className="flex h-[54px] items-center gap-5">
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <ChampionIcon
                        championId={champion.championId}
                        championName={champion.championName}
                        staticData={staticData}
                        size={34}
                        className="!rounded-[9px]"
                      />
                      <span className="truncate text-[15px] font-semibold text-ink">{champion.championName}</span>
                    </span>
                    <span className="tnum w-[80px] shrink-0 text-right text-[15px] font-bold text-ink">{champion.games}</span>
                    <span className="tnum w-[90px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                      {champion.winRate === null ? '–' : `${Math.round(champion.winRate)}%`}
                    </span>
                    <span className="tnum w-[80px] shrink-0 text-right text-[15px] font-medium text-ink-muted">
                      {champion.players}
                    </span>
                  </li>
                ))}
              </ul>
              {dashboard.champions.length > champions.length && (
                <div className="border-t border-line">
                  <ShowMore onClick={() => setAllChampions(true)}>Show all {dashboard.champions.length} champions</ShowMore>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-[12px] bg-panel px-5 pt-[18px] pb-1.5 min-[1200px]:w-[360px] min-[1200px]:shrink-0">
          <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">
            All {dashboard.counted} {dashboard.counted === 1 ? 'game' : 'games'}
          </h2>
          <dl className="mt-1.5 divide-y divide-line">
            {[
              ['Kills', overview.kills.toLocaleString('en-GB')],
              ['Average length', duration(overview.averageDuration)],
              ['Blue side wins', String(overview.blueWins)],
              ['Red side wins', String(overview.redWins)],
            ].map(([label, value]) => (
              <div key={label} className="flex h-[52px] items-center justify-between">
                <dt className="text-[15px] font-medium text-ink-muted">{label}</dt>
                <dd className="tnum text-[17px] font-bold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          {dashboard.resolved < dashboard.counted && (
            <p className="pb-3 text-[13px] font-medium text-ink-muted">
              {dashboard.counted - dashboard.resolved} without a result: counted for performance, not for wins.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
