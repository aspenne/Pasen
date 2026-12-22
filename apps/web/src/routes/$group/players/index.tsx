import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ChevronDownIcon, ChevronsUpDownIcon, Gamepad2Icon } from 'lucide-react'
import type { QueueScope } from '@pasen/shared'

import { PageHeader } from '@/components/layout/PageHeader'
import { DECAY_URGENT_DAYS } from '@/components/DecayNote'
import { Skeleton } from '@/components/ui/skeleton'
import { useSort } from '@/hooks/useSort'
import { api, type GroupMember, type MemberRank, type StaticData } from '@/lib/api'
import { profileIcon, useStaticData } from '@/lib/ddragon'
import { rankScore, rankedQueueFor, tierCrest } from '@/lib/format'
import { tierBands } from '@/lib/rails'

export const Route = createFileRoute('/$group/players/')({ component: PlayersPage })

/** "Grandmaster", from Riot's "GRANDMASTER". */
function tierName(tier: string | null): string {
  if (!tier) return 'Unranked'
  return tier.charAt(0) + tier.slice(1).toLowerCase()
}

/** "Diamond I"; the apex tiers have no division worth writing. */
function divisionName(rank: MemberRank): string {
  const name = tierName(rank.tier)
  return APEX.has((rank.tier ?? '').toUpperCase()) || !rank.rank ? name : `${name} ${rank.rank}`
}

/** The whole roster as one ladder, cut down to a tier by the filter above it. */
function PlayersPage() {
  const { group } = useParams({ from: '/$group/players/' })
  const { scope } = useSearch({ from: '/$group' })
  const { data: staticData } = useStaticData()
  const { data, isPending } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  const { data: live } = useQuery({
    queryKey: ['live', group],
    queryFn: () => api.live(group),
    refetchInterval: 20_000,
  })

  const playing = new Set(
    (live?.games ?? []).flatMap((game) => game.participants.flatMap((participant) => participant.memberSlug ?? []))
  )
  const members = data?.members ?? []
  const bands = tierBands(members, scope)
  const [tier, setTier] = useState<string>('all')
  // A tier the current queue does not have falls back to everyone.
  const chosen = bands.some((band) => band.tier === tier) ? tier : 'all'

  // The place is the one held in the whole group, whatever the filter or the sort.
  const ladder = bands
    .flatMap((band) => band.members)
    .map(({ member }, index) => ladderRow(member, scope, index + 1))
  const ranked = ladder.filter((row) => row.rank !== null)
  const { sorted, key, direction, toggle } = useSort(ranked, 'score')
  const rows = [...sorted, ...ladder.filter((row) => row.rank === null)].filter(
    (row) => chosen === 'all' || row.tier === chosen
  )

  const head = (column: SortKey, label: string, className = '') => {
    const active = key === column
    const Icon = active ? ChevronDownIcon : ChevronsUpDownIcon
    return (
      <th
        scope="col"
        aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : undefined}
        className={`${HEAD} text-right ${className}`}
      >
        <button
          type="button"
          onClick={() => toggle(column)}
          className={`tap inline-flex items-center justify-end gap-1 ${active ? 'font-bold text-ink' : 'hover:text-ink'}`}
        >
          {label}
          <Icon className={`size-3.5 ${active && direction === 'asc' ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </th>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Players"
        subtitle={
          data && (
            <span className="flex flex-wrap items-center gap-x-[18px] gap-y-1">
              <span>
                {members.length} {members.length === 1 ? 'player' : 'players'}, by{' '}
                {rankedQueueFor(scope) === 'RANKED_FLEX_SR' ? 'flex' : 'solo/duo'} rank
              </span>
              {playing.size > 0 && (
                <span className="flex items-center gap-[7px]">
                  <Gamepad2Icon className="size-[17px] text-accent" aria-hidden />
                  {playing.size} in game now
                </span>
              )}
            </span>
          )
        }
      />

      {isPending ? (
        <Skeleton className="h-[420px] rounded-[12px]" />
      ) : (
        <>
          <div role="group" aria-label="Tier" className="flex flex-wrap gap-2">
            {[
              { key: 'all', label: 'All', count: members.length },
              ...bands.flatMap((band) =>
                band.tier ? [{ key: band.tier, label: tierName(band.tier), count: band.members.length }] : []
              ),
            ].map((entry) => (
              <button
                key={entry.key}
                type="button"
                aria-pressed={entry.key === chosen}
                onClick={() => setTier(entry.key)}
                className={`tap flex h-9 items-center gap-2 rounded-[8px] border px-3 text-[14px] font-semibold transition-colors ${
                  entry.key === chosen
                    ? 'border-accent bg-panel-raised text-ink'
                    : 'border-line text-ink-muted hover:bg-panel hover:text-ink'
                }`}
              >
                {entry.label}
                <span className="tnum font-medium text-ink-muted">{entry.count}</span>
              </button>
            ))}
          </div>

          <section aria-label="Ladder" className="panel px-3 pt-2 pb-1.5 @[760px]:px-4">
            <table className="w-full border-separate border-spacing-0 [&_tbody_tr:last-child>*]:border-b-0">
              <thead>
                <tr>
                  <th scope="col" className={`${HEAD} w-8 text-right @[760px]:w-12`}>
                    #
                  </th>
                  <th scope="col" className={`${HEAD} text-left`}>
                    Player
                  </th>
                  <th scope="col" className={`${HEAD} hidden text-left @[620px]:table-cell`}>
                    Rank
                  </th>
                  {head('score', 'LP')}
                  <th scope="col" className={`${HEAD} hidden text-right @[760px]:table-cell`}>
                    Won–lost
                  </th>
                  {head('games', 'Games', 'hidden @[900px]:table-cell')}
                  {head('winRate', 'Win rate')}
                  <th scope="col" className={`${HEAD} hidden text-right @[760px]:table-cell`}>
                    Decay in
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <PlayerRow
                    key={row.member.slug}
                    row={row}
                    group={group}
                    scope={scope}
                    inGame={playing.has(row.member.slug)}
                    staticData={staticData}
                  />
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}

const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])
const HEAD = 'h-10 border-b border-line px-2 text-[13px] font-medium whitespace-nowrap text-ink-muted @[760px]:px-3'
const CELL = 'h-[54px] border-b border-line px-2 text-[15px] whitespace-nowrap @[760px]:px-3'

type SortKey = 'score' | 'games' | 'winRate'
type LadderRow = {
  member: GroupMember
  place: number
  tier: string | null
  /** Null for a player with no standing in this queue. */
  rank: MemberRank | null
  score: number
  games: number
  winRate: number
}

function ladderRow(member: GroupMember, scope: QueueScope, place: number): LadderRow {
  const rank = member.ranks.find((entry) => entry.queueType === rankedQueueFor(scope) && entry.tier) ?? null
  const games = rank ? rank.wins + rank.losses : 0
  return {
    member,
    place,
    tier: rank?.tier?.toUpperCase() ?? null,
    rank,
    score: rankScore(rank ?? undefined),
    games,
    winRate: rank && games > 0 ? (rank.wins / games) * 100 : 0,
  }
}

function PlayerRow({
  row: { member, place, tier, rank, games, winRate },
  group,
  scope,
  inGame,
  staticData,
}: {
  row: LadderRow
  group: string
  scope: QueueScope
  inGame: boolean
  staticData?: StaticData
}) {
  const icon = profileIcon(staticData?.version ?? null, member.accounts[0]?.profileIconId ?? null)
  const crest = tierCrest(tier)
  const decay = rank?.decay ?? null
  const days = decay ? (decay.inactive ? 0 : decay.daysLeft) : null

  return (
    <tr className="group/row hover:bg-panel-raised/50">
      <td className={`${CELL} tnum text-right font-medium text-ink-muted`}>{rank ? place : ''}</td>
      <th scope="row" className={`${CELL} w-full max-w-0 text-left`}>
        <Link
          to="/$group/players/$member"
          params={{ group, member: member.slug }}
          search={{ scope }}
          className="tap flex items-center gap-3"
        >
          {icon ? (
            <img src={icon} alt="" aria-hidden width={32} height={32} loading="lazy" className="size-8 shrink-0 rounded-[8px]" />
          ) : (
            <span aria-hidden className="size-8 shrink-0 rounded-[8px] bg-line-strong" />
          )}
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-semibold text-ink group-hover/row:text-link">{member.displayName}</span>
              {inGame && <Gamepad2Icon aria-label="in game" className="size-[17px] shrink-0 text-accent" />}
            </span>
            <span className="truncate text-[13px] font-medium text-ink-muted @[620px]:hidden">
              {rank ? divisionName(rank) : 'Unranked'}
            </span>
          </span>
        </Link>
      </th>
      <td className={`${CELL} hidden font-medium @[620px]:table-cell ${rank ? 'text-ink' : 'text-ink-muted'}`}>
        <span className="flex items-center gap-2.5">
          {crest && <img src={crest} alt="" aria-hidden width={24} height={24} className="size-6 shrink-0" />}
          {rank ? divisionName(rank) : 'Unranked'}
        </span>
      </td>
      <td className={`${CELL} tnum text-right font-bold text-ink`}>{rank?.leaguePoints.toLocaleString('en-GB')}</td>
      <td className={`${CELL} tnum hidden text-right font-medium text-ink-muted @[760px]:table-cell`}>
        {rank && `${rank.wins}–${rank.losses}`}
      </td>
      <td className={`${CELL} tnum hidden text-right font-medium text-ink-muted @[900px]:table-cell`}>{rank && games}</td>
      <td className={`${CELL} tnum text-right font-medium text-ink`}>
        {rank && games > 0 && (
          <span className="flex items-center justify-end gap-3">
            <span aria-hidden className="hidden h-1.5 w-[72px] overflow-hidden rounded-[3px] bg-panel-raised @[1020px]:block">
              <span
                className={`block h-full rounded-[3px] ${winRate >= 50 ? 'bg-accent' : 'bg-ink-muted'}`}
                style={{ width: `${winRate}%` }}
              />
            </span>
            <span className="w-[50px]">{winRate.toFixed(1)}%</span>
          </span>
        )}
      </td>
      <td
        className={`${CELL} tnum hidden text-right font-medium @[760px]:table-cell ${
          days !== null && days <= DECAY_URGENT_DAYS ? 'text-loss' : 'text-ink-muted'
        }`}
      >
        {days === null ? '' : days === 0 ? 'Decaying' : `${days} ${days === 1 ? 'day' : 'days'}`}
      </td>
    </tr>
  )
}
