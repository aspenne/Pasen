import { useState } from 'react'
import { ChevronDownIcon, ChevronsUpDownIcon, Gamepad2Icon } from 'lucide-react'
import { PLATFORM_SHORT, type Platform } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import { ResultPlate } from '@/components/GameRow'
import type { ChampionPoolEntry, LadderStanding, MatchHistoryEntry, MemberRank, StaticData } from '@/lib/api'
import type { ComparisonRow } from '@/lib/compare'
import { championSplash, profileIcon } from '@/lib/ddragon'
import { positionLabel, tierCrest } from '@/lib/format'
import { useSort } from '@/hooks/useSort'

const QUEUE_NAMES: Record<string, string> = {
  RANKED_SOLO_5x5: 'Solo/duo',
  RANKED_FLEX_SR: 'Flex',
  RANKED_PREMADE_5x5: '5v5',
}
const QUEUE_ORDER = ['RANKED_SOLO_5x5', 'RANKED_FLEX_SR']
const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

/** "Grandmaster", from "GRANDMASTER"; "Emerald 2" below the apex. */
function tierLabel(rank: MemberRank): string {
  const tier = (rank.tier ?? '').toUpperCase()
  const name = tier.charAt(0) + tier.slice(1).toLowerCase()
  const roman: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4' }
  return APEX.has(tier) || !rank.rank ? name : `${name} ${roman[rank.rank] ?? rank.rank}`
}

/** "12 Dec". */
export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** Who the page is about: their name, their accounts, their ranks, on their champion's art. */
export function ProfileHero({
  name,
  riotId,
  level,
  profileIconId,
  ranks,
  ladder,
  liveChampion,
  championId,
  staticData,
}: {
  name: string
  riotId?: string
  level?: number | null
  profileIconId: number | null
  ranks: MemberRank[]
  ladder?: LadderStanding
  /** The champion they are on right now, if they are in a game. */
  liveChampion?: string | null
  /** The champion whose art fills the right of the card. */
  championId?: number
  staticData?: StaticData
}) {
  const icon = profileIcon(staticData?.version ?? null, profileIconId)
  const splash = championSplash(staticData?.champions?.[String(championId)]?.slug)
  const tag = riotId?.split('#')[1]
  const shown = ranks
    .filter((rank) => rank.tier)
    .sort((a, b) => {
      const left = QUEUE_ORDER.indexOf(a.queueType)
      const right = QUEUE_ORDER.indexOf(b.queueType)
      return (left === -1 ? 9 : left) - (right === -1 ? 9 : right)
    })

  return (
    <section className="flex overflow-hidden rounded-[12px] bg-panel min-[1100px]:h-[236px]">
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-6 p-6">
        <div className="flex items-center gap-[18px]">
          {icon ? (
            <img src={icon} alt="" aria-hidden width={76} height={76} className="size-[60px] shrink-0 rounded-[14px] sm:size-[76px]" />
          ) : (
            <span aria-hidden className="size-[60px] shrink-0 rounded-[14px] bg-line-strong sm:size-[76px]" />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="truncate text-[28px] leading-tight font-bold text-ink sm:text-[34px]">{name}</h1>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[15px] font-medium text-ink-muted">
              {(tag || level) && (
                <span>{[tag && `#${tag}`, level && `level ${level}`].filter(Boolean).join(', ')}</span>
              )}
              {liveChampion && (
                <span className="flex items-center gap-1.5 font-semibold text-link">
                  <Gamepad2Icon className="size-[17px] text-accent" aria-hidden />
                  In game on {liveChampion}
                </span>
              )}
            </div>
          </div>
        </div>

        {shown.length > 0 && (
          <div className="flex flex-wrap gap-x-5 gap-y-4">
            {shown.map((rank, place) => {
              const crest = tierCrest(rank.tier)
              const notes = [
                place === 0 && rank.queueType === 'RANKED_SOLO_5x5' && ladder?.position
                  ? `#${ladder.position.toLocaleString('en-GB')} in ${PLATFORM_SHORT[ladder.platform as Platform] ?? ladder.platform}`
                  : null,
                rank.decay
                  ? rank.decay.inactive || rank.decay.daysLeft === 0
                    ? `decaying, −${rank.decay.lpPerDay} LP a day`
                    : `decays in ${rank.decay.daysLeft} ${rank.decay.daysLeft === 1 ? 'day' : 'days'}`
                  : null,
              ].filter(Boolean) as string[]
              const note = notes.join(', ')
              return (
                <div key={rank.queueType} className="flex min-w-[220px] flex-1 gap-3 min-[1100px]:max-w-[290px]">
                  {crest && <img src={crest} alt="" aria-hidden width={38} height={38} className="size-[38px] shrink-0" />}
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[17px] font-bold text-ink">{tierLabel(rank)}</span>
                      <span className="tnum text-[16px] font-semibold text-ink">{rank.leaguePoints} LP</span>
                    </div>
                    <span className="text-[14px] font-medium text-ink-muted">
                      {QUEUE_NAMES[rank.queueType] ?? rank.queueType}, {rank.wins}W {rank.losses}L
                    </span>
                    {note && (
                      <span className="text-[14px] font-medium text-ink-muted">
                        {note.charAt(0).toUpperCase() + note.slice(1)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
      {splash && (
        <div className="relative hidden w-[364px] shrink-0 overflow-hidden min-[1100px]:block">
          <img src={splash} alt="" aria-hidden className="absolute inset-0 size-full max-w-none object-cover object-[30%_20%]" />
        </div>
      )}
    </section>
  )
}

/** A segmented choice: the chosen option lifted, the others flat. */
export function Segmented<T extends string | number | null>({
  options,
  value,
  onChange,
  label,
  ground = 'bg-panel',
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  label: string
  /** The track's colour: a panel on the page, the page inside a panel. */
  ground?: string
}) {
  return (
    <div role="group" aria-label={label} className={`flex h-10 items-center gap-0.5 rounded-[8px] p-1 ${ground}`}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`flex h-8 items-center rounded-[6px] px-3.5 text-[14px] transition-colors ${
            option.value === value ? 'bg-panel-raised font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** The player's figures beside the group's average and best. */
export function AgainstGroup({ rows, name }: { rows: ComparisonRow[]; name: string }) {
  return (
    <section className="flex-1 rounded-[12px] bg-panel px-5 pt-[18px] pb-2">
      <h2 className="flex h-7 items-center text-[19px] font-bold text-ink">Against the group</h2>
      <div className="flex h-7 items-center gap-5 text-[13px] font-medium text-ink-muted">
        <span className="flex-1" />
        <span className="w-[70px] truncate text-right">{name}</span>
        <span className="w-[70px] text-right">Average</span>
        <span className="w-[70px] text-right">Best</span>
      </div>
      <div className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.key} className="flex h-[46px] items-center gap-5 text-[15px]">
            <span className="flex-1 font-medium text-ink">{row.label}</span>
            <span className="tnum w-[70px] text-right font-bold text-ink">{row.format(row.player)}</span>
            <span className="tnum w-[70px] text-right font-medium text-ink-muted">{row.format(row.average)}</span>
            <span className="tnum w-[70px] text-right font-medium text-ink-muted">{row.format(row.best)}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

/** The last games as a strip of results, then one line each. */
export function LastGames({ entries, staticData }: { entries: MatchHistoryEntry[]; staticData?: StaticData }) {
  const decided = entries.filter((entry) => !entry.remake)
  const won = decided.filter((entry) => entry.win).length
  return (
    <section className="flex-1 rounded-[12px] bg-panel px-5 pt-[18px] pb-2">
      <h2 className="flex h-7 items-center justify-between gap-3">
        <span className="text-[19px] font-bold text-ink">Last {entries.length} games</span>
        <span
          role="img"
          aria-label={`${won} won, ${decided.length - won} lost`}
          className="flex items-center gap-1"
        >
          {/* Oldest first, so the strip reads left to right like the games were played. */}
          {[...entries].reverse().map((entry) => (
            <span
              key={entry.matchId}
              className={`h-4 w-2 rounded-[3px] ${entry.remake ? 'bg-line-strong' : entry.win ? 'bg-win' : 'bg-loss'}`}
            />
          ))}
        </span>
      </h2>
      <div className="mt-2.5 divide-y divide-line">
        {entries.slice(0, 8).map((entry) => (
          <div key={entry.matchId} className="flex h-[58px] items-center gap-4">
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <ChampionIcon
                championId={entry.championId}
                championName={entry.championName}
                staticData={staticData}
                size={38}
                className="!rounded-[10px]"
              />
              <span className="flex min-w-0 flex-col gap-px">
                <span className="truncate text-[15px] font-semibold text-ink">{entry.championName}</span>
                <span className="truncate text-[13px] font-medium text-ink-muted">
                  {positionLabel(entry.teamPosition) ?? (entry.subteamPlacement ? `#${entry.subteamPlacement}` : '')}
                </span>
              </span>
            </span>
            <span className="w-[54px] shrink-0">
              <ResultPlate win={entry.win} remake={entry.remake} />
            </span>
            <span className="tnum w-[88px] shrink-0 text-right text-[15px] font-bold text-ink">
              {entry.kills} / {entry.deaths} / {entry.assists}
            </span>
            <span className="hidden w-[54px] shrink-0 text-right text-[15px] font-medium text-ink-muted sm:block">
              {shortDate(entry.gameCreation)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

type SortKey = 'games' | 'winRate' | 'kda' | 'csPerMinute' | 'lastPlayedAt'

/** Every champion played, sortable by any column, the games drawn as a bar. */
export function ChampionTable({ entries, staticData }: { entries: ChampionPoolEntry[]; staticData?: StaticData }) {
  const { sorted, key, direction, toggle } = useSort(entries, 'games')
  const [all, setAll] = useState(false)
  const most = Math.max(1, ...entries.map((entry) => entry.games))
  const shown = all ? sorted : sorted.slice(0, 20)

  const head = (column: SortKey, label: string, width: string, align: 'left' | 'right' = 'right') => {
    const active = key === column
    const Icon = active ? ChevronDownIcon : ChevronsUpDownIcon
    return (
      <button
        type="button"
        onClick={() => toggle(column)}
        aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}
        className={`flex items-center gap-[5px] text-[13px] ${width} ${align === 'right' ? 'justify-end' : ''} ${
          active ? 'font-bold text-ink' : 'font-medium text-ink-muted hover:text-ink'
        }`}
      >
        {label}
        <Icon className={`size-3.5 ${active && direction === 'asc' ? 'rotate-180' : ''}`} aria-hidden />
      </button>
    )
  }

  if (entries.length === 0) {
    return <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">No champion played in this queue.</p>
  }

  return (
    <section className="overflow-x-auto rounded-[12px] bg-panel px-5 py-2.5">
      <div className="min-w-[640px]">
        <div className="flex h-7 items-center gap-5">
          <span className="w-[220px] text-[13px] font-medium text-ink-muted">Champion</span>
          {head('games', 'Games', 'flex-1', 'left')}
          {head('winRate', 'Win rate', 'w-[90px]')}
          {head('kda', 'KDA', 'w-[80px]')}
          {head('csPerMinute', 'CS per minute', 'w-[124px]')}
          {head('lastPlayedAt', 'Last played', 'w-[110px]')}
        </div>
        <div className="divide-y divide-line">
          {shown.map((entry) => (
            <div key={entry.championId} className="flex h-[66px] items-center gap-5">
              <span className="flex w-[220px] items-center gap-2.5">
                <ChampionIcon
                  championId={entry.championId}
                  championName={entry.championName}
                  staticData={staticData}
                  size={42}
                  className="!rounded-[10px]"
                />
                <span className="truncate text-[16px] font-semibold text-ink">{entry.championName}</span>
              </span>
              <span className="flex flex-1 items-center gap-2.5">
                <span className="tnum w-9 text-[16px] font-bold text-ink">{entry.games}</span>
                <span
                  aria-hidden
                  className="h-2 rounded-[3px] bg-accent"
                  style={{ width: `${Math.max(2, (entry.games / most) * 100)}%`, maxWidth: 'calc(100% - 46px)' }}
                />
              </span>
              <span className="tnum w-[90px] text-right text-[15px] font-medium text-ink-muted">{Math.round(entry.winRate)}%</span>
              <span className="tnum w-[80px] text-right text-[15px] font-medium text-ink-muted">{entry.kda.toFixed(2)}</span>
              <span className="tnum w-[124px] text-right text-[15px] font-medium text-ink-muted">
                {entry.csPerMinute.toFixed(1)}
              </span>
              <span className="w-[110px] text-right text-[15px] font-medium text-ink-muted">{shortDate(entry.lastPlayedAt)}</span>
            </div>
          ))}
        </div>
        {sorted.length > shown.length && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="flex h-10 items-center gap-2 text-[15px] font-semibold text-link hover:text-ink"
          >
            Show {sorted.length - shown.length} more
            <ChevronDownIcon className="size-[17px]" aria-hidden />
          </button>
        )}
      </div>
    </section>
  )
}
