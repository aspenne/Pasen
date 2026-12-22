import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ChevronDownIcon, ChevronRightIcon } from 'lucide-react'
import type { QueueScope } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import { MatchScoreboard } from '@/components/MatchScoreboard'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type FeedMatch, type FeedMember, type StaticData } from '@/lib/api'
import { customGameIdOf } from '@/lib/customs'
import { useStaticData } from '@/lib/ddragon'
import { clockTime, duration, positionLabel } from '@/lib/format'

/** The result, a word in its colour: green won, red lost, grey for a remake. */
export function ResultLabel({ win, remake }: { win: boolean; remake?: boolean }) {
  const [label, tone] = remake ? ['Remake', 'text-ink-muted'] : win ? ['Won', 'text-win'] : ['Lost', 'text-loss']
  return (
    <span
      title={remake ? 'Ended early after a leaver: neither a win nor a loss' : undefined}
      className={`text-[15px] font-bold ${tone}`}
    >
      {label}
    </span>
  )
}

/**
 * A game as a row: a click opens the other nine players under it. An inhouse
 * goes to its own page instead, with the scoreboard the capture can fill.
 */
export function ExpandableGameRow({
  matchId,
  group,
  scope,
  className,
  children,
}: {
  matchId: string
  group: string
  scope: QueueScope
  /** The row's height and spacing. */
  className: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const customId = customGameIdOf(matchId)
  const { data: detail, isPending } = useQuery({
    queryKey: ['match', group, matchId],
    queryFn: () => api.match(group, matchId),
    enabled: open && !customId,
    // A finished match never changes.
    staleTime: Number.POSITIVE_INFINITY,
  })

  const { data: staticData } = useStaticData()

  if (customId) {
    return (
      <Link
        to="/$group/customs/$id"
        params={{ group, id: customId }}
        search={{ scope }}
        className={`flex items-center hover:opacity-90 ${className}`}
      >
        {children}
        <ChevronRightIcon className="size-[18px] shrink-0 text-ink-muted" aria-hidden />
      </Link>
    )
  }

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((previous) => !previous)}
        className={`flex w-full items-center text-left hover:opacity-90 ${className}`}
      >
        {children}
        <ChevronDownIcon
          className={`size-[18px] shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden
        />
      </button>
      {open && (
        <div className="mb-3 rounded-[10px] bg-ground px-[18px] pt-3.5 pb-[18px]">
          {isPending ? (
            <Skeleton className="h-[184px] rounded-[8px]" />
          ) : detail ? (
            <MatchScoreboard detail={detail} staticData={staticData} groupSlug={group} scope={scope} />
          ) : (
            <p className="text-[14px] text-ink-muted">Scoreboard unavailable for this game.</p>
          )}
        </div>
      )}
    </div>
  )
}

/** The player and the champion they played, as a row opens with. */
export function WhoCell({
  championId,
  championName,
  title,
  detail,
  staticData,
  size = 48,
}: {
  championId: number
  championName: string
  title: string
  detail: string
  staticData?: StaticData
  size?: number
}) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <ChampionIcon
        championId={championId}
        championName={championName}
        staticData={staticData}
        size={size}
        className="!rounded-[10px]"
      />
      <span className="flex min-w-0 flex-col gap-px">
        <span className="truncate text-[16px] font-semibold text-ink">{title}</span>
        <span className="truncate text-[13px] font-medium text-ink-muted">{detail}</span>
      </span>
    </span>
  )
}

/**
 * One player's game in the day's list: who, on what, the result, the line,
 * how long and when.
 */
export function DayGameRow({
  match,
  member,
  staticData,
  group,
  scope,
  timezone,
}: {
  match: FeedMatch
  member: FeedMember
  staticData?: StaticData
  group: string
  scope: QueueScope
  timezone: string
}) {
  const role = positionLabel(member.teamPosition)
  return (
    <ExpandableGameRow matchId={match.matchId} group={group} scope={scope} className="h-[60px] gap-3 @[620px]:gap-4">
      <span className="tnum w-[42px] shrink-0 text-[14px] @[620px]:text-[15px] font-medium text-ink-muted">
        {clockTime(match.gameCreation, timezone)}
      </span>
      <WhoCell
        championId={member.championId}
        championName={member.championName}
        title={member.displayName}
        detail={[member.championName, role, member.subteamPlacement ? `#${member.subteamPlacement}` : null]
          .filter(Boolean)
          .join(', ')}
        staticData={staticData}
        size={38}
      />
      {/* The result sits over the score on a phone, where the name needs the width. */}
      <span className="flex shrink-0 flex-col items-end @[620px]:contents">
        <span className="shrink-0 @[620px]:w-[54px]">
          <ResultLabel win={member.win} remake={match.remake} />
        </span>
        <span className="tnum shrink-0 text-right text-[14px] font-bold whitespace-nowrap text-ink @[620px]:w-[88px] @[620px]:text-[15px]">
          {member.kills} / {member.deaths} / {member.assists}
        </span>
      </span>
      <span className="tnum hidden w-[64px] shrink-0 text-right text-[15px] font-medium text-ink-muted @[620px]:block">
        {member.cs} CS
      </span>
      <span className="tnum hidden w-[50px] shrink-0 text-right text-[15px] font-medium text-ink-muted @[620px]:block">
        {duration(match.gameDuration)}
      </span>
    </ExpandableGameRow>
  )
}
