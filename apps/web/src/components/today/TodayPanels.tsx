import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { QueueScope } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import { ItemRow } from '@/components/ItemRow'
import type { FeedMatch, FeedMember, LesBoard, StaticData } from '@/lib/api'
import type { DayStanding } from '@/lib/day'
import { championSplash } from '@/lib/ddragon'
import { duration, kda, positionLabel } from '@/lib/format'
import { signed } from '@/lib/ladder'

/** (K + A) / D, with a deathless game counted as one death. */
function ratio(member: FeedMember): number {
  return (member.kills + member.assists) / Math.max(member.deaths, 1)
}

/**
 * The day's best game: the best KDA among the games won, or among all of them
 * on a day with no win. A remake never counts.
 */
export function bestGame(matches: FeedMatch[]): { match: FeedMatch; member: FeedMember } | null {
  const played = matches
    .filter((match) => !match.remake)
    .flatMap((match) => match.members.map((member) => ({ match, member })))
  const pool = played.some(({ member }) => member.win) ? played.filter(({ member }) => member.win) : played
  return pool.reduce<{ match: FeedMatch; member: FeedMember } | null>(
    (best, entry) => (!best || ratio(entry.member) > ratio(best.member) ? entry : best),
    null
  )
}

/** The best game of the day, on its champion's art. */
export function BestGame({
  match,
  member,
  staticData,
  lp,
}: {
  match: FeedMatch
  member: FeedMember
  staticData?: StaticData
  /** The player's LP for the whole day, when the scope has LP. */
  lp?: number | null
}) {
  const slug = staticData?.champions?.[String(member.championId)]?.slug
  const splash = championSplash(slug)
  const role = positionLabel(member.teamPosition)
  return (
    <section
      aria-label="Best game of the day"
      className="flex flex-col overflow-hidden rounded-[12px] bg-panel @[720px]:h-[216px] @[720px]:flex-row"
    >
      <div className="relative h-[160px] shrink-0 overflow-hidden bg-panel-raised @[720px]:h-full @[720px]:w-[384px]">
        {splash && (
          <img
            src={splash}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full max-w-none object-cover object-[30%_20%]"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col justify-between gap-4 p-6">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] font-medium text-ink-muted">Best game of the day</span>
          <span className="text-[24px] leading-tight font-bold text-ink">{member.displayName}</span>
          <span className="text-[15px] font-medium text-ink-muted">
            {member.championName}
            {role && `, ${role}`}, {member.win ? 'won' : 'lost'} in {duration(match.gameDuration)}
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span className="tnum text-[24px] leading-tight font-bold text-ink">
              {member.kills} / {member.deaths} / {member.assists}
            </span>
            <span className="text-[15px] font-medium text-ink-muted">
              {kda(member.kills, member.deaths, member.assists)} KDA
              {lp !== null && lp !== undefined && `, ${signed(lp)} LP today`}
            </span>
          </div>
          <ItemRow items={member.items} staticData={staticData} slotClassName="size-[30px] !rounded-[6px]" />
        </div>
      </div>
    </section>
  )
}

/** Who played on the day, by the LP they made (or by results, for a scope without LP). */
export function DayStandingsPanel({
  standings,
  group,
  scope,
  staticData,
}: {
  standings: DayStanding[]
  group: string
  scope: QueueScope
  staticData?: StaticData
}) {
  const byLp = standings.some((standing) => standing.lp !== null)
  const ordered = byLp ? [...standings].sort((a, b) => (b.lp ?? 0) - (a.lp ?? 0)) : standings
  return (
    <section aria-labelledby="day-standings" className="flex flex-col gap-1">
      <h2 id="day-standings" className="flex h-7 items-center justify-between">
        <span className="text-[19px] font-bold text-ink">Standings</span>
        <span className="text-[14px] font-medium text-ink-muted">{byLp ? 'LP today' : 'Today'}</span>
      </h2>
      {ordered.length === 0 ? (
        <p className="py-2 text-[15px] font-medium text-ink-muted">Nobody has played yet.</p>
      ) : (
        <ol>
          {ordered.map((standing) => {
            const champion = standing.champions[0]
            const ratioLine = standing.deaths === 0 && standing.kills + standing.assists > 0
              ? 'Perfect'
              : `${kda(standing.kills, standing.deaths, standing.assists)} KDA`
            return (
              <li key={standing.memberSlug}>
                <Link
                  to="/$group/players/$member"
                  params={{ group, member: standing.memberSlug }}
                  search={{ scope }}
                  className="group flex h-[52px] items-center gap-3"
                >
                  {champion && (
                    <ChampionIcon
                      championId={champion.championId}
                      championName={champion.championName}
                      staticData={staticData}
                      size={36}
                      className="!rounded-[9px]"
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="truncate text-[15px] font-semibold text-ink group-hover:text-link">
                      {standing.displayName}
                    </span>
                    <span className="truncate text-[13px] font-medium text-ink-muted">
                      {standing.wins} won, {standing.losses} lost, {ratioLine}
                    </span>
                  </span>
                  {standing.lp !== null ? (
                    <span
                      className={`tnum shrink-0 text-[17px] font-bold ${
                        standing.lp > 0 ? 'text-win' : standing.lp < 0 ? 'text-loss' : 'text-ink-muted'
                      }`}
                    >
                      {signed(standing.lp)}
                    </span>
                  ) : (
                    <span className="tnum shrink-0 text-[17px] font-bold text-ink">
                      {standing.wins}–{standing.losses}
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

/** A LAN's teams, each as a bar from zero towards what it won or lost. */
export function LanRoadPanel({ board, group, scope }: { board: LesBoard; group: string; scope: QueueScope }) {
  const days = Math.max(0, Math.ceil((Date.parse(board.event.endsAt) - Date.now()) / 86_400_000))
  const widest = Math.max(1, ...board.teams.map((team) => Math.abs(team.lpGained)))
  const to = board.event.key === 'insalan' ? '/$group/lan' : '/$group/lan/les'
  return (
    <section aria-labelledby={`road-${board.event.key}`} className="flex flex-col gap-4">
      <h2 id={`road-${board.event.key}`} className="flex h-7 items-center justify-between gap-3">
        <span className="text-[19px] font-bold text-ink">Road to {board.event.name}</span>
        <span className="shrink-0 text-[14px] font-medium text-ink-muted">
          {days} {days === 1 ? 'day' : 'days'}
        </span>
      </h2>
      {board.teams.map((team) => {
        const share = (Math.abs(team.lpGained) / widest) * 50
        return (
          <div key={team.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <span className="truncate text-[15px] font-semibold text-ink">{team.name}</span>
              <span
                className={`tnum shrink-0 text-[16px] font-bold ${
                  team.lpGained > 0 ? 'text-win' : team.lpGained < 0 ? 'text-loss' : 'text-ink-muted'
                }`}
              >
                {signed(team.lpGained)}
              </span>
            </div>
            <div aria-hidden className="relative h-3.5">
              <span className="absolute top-0 left-1/2 h-3.5 w-0.5 -translate-x-1/2 bg-ink-muted" />
              {team.lpGained !== 0 && (
                <span
                  className={`absolute top-[3px] h-2 rounded-[3px] ${team.lpGained > 0 ? 'bg-win' : 'bg-loss'}`}
                  style={
                    team.lpGained > 0
                      ? { left: 'calc(50% + 1px)', width: `${share}%` }
                      : { right: 'calc(50% + 1px)', width: `${share}%` }
                  }
                />
              )}
            </div>
          </div>
        )
      })}
      <Link
        to={to}
        params={{ group }}
        search={{ scope }}
        className="flex h-10 items-center gap-2 self-start text-[15px] font-semibold text-link hover:text-ink"
      >
        Open the LAN page
        <ChevronRightIcon className="size-[17px]" aria-hidden />
      </Link>
    </section>
  )
}
