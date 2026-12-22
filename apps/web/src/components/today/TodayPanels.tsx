import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { QueueScope } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import { ItemRow } from '@/components/ItemRow'
import { DECAY_URGENT_DAYS } from '@/components/DecayNote'
import type { DailyFeed, FeedMatch, FeedMember, GroupMember, LesBoard, StaticData } from '@/lib/api'
import type { DayStanding } from '@/lib/day'
import { championSplash, profileIcon } from '@/lib/ddragon'
import { duration, kda, positionLabel, rankLabel, rankedQueueFor } from '@/lib/format'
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

/** The day in figures, on one line. */
export function DayFigures({ totals, lp }: { totals: DailyFeed['totals']; lp: number | null }) {
  const figures: { label: string; value: string; tone?: string }[] = [
    { label: 'Games', value: String(totals.games) },
    { label: 'Won', value: String(totals.wins) },
    { label: 'Lost', value: String(totals.losses) },
    ...(totals.remakes ? [{ label: 'Remade', value: String(totals.remakes) }] : []),
    { label: 'Win rate', value: totals.wins + totals.losses > 0 ? `${totals.winRate}%` : '–' },
    { label: 'Champions', value: String(totals.championsPlayed) },
    ...(lp !== null ? [{ label: 'Group LP', value: signed(lp), tone: lpTone(lp) }] : []),
  ]
  return (
    // The gaps show the line colour through, which draws the rules between cells.
    <dl className="panel flex flex-wrap gap-px overflow-hidden !bg-line">
      {figures.map((figure) => (
        <div key={figure.label} className="flex min-w-[96px] flex-1 flex-col gap-0.5 bg-panel px-5 py-3.5">
          <dt className="text-[14px] font-medium text-ink-muted">{figure.label}</dt>
          <dd className={`tnum text-[24px] leading-tight font-bold ${figure.tone ?? 'text-ink'}`}>{figure.value}</dd>
        </div>
      ))}
    </dl>
  )
}

function lpTone(lp: number): string {
  return lp > 0 ? 'text-win' : lp < 0 ? 'text-loss' : 'text-ink-muted'
}

/** The best game of the day, on its champion's art. */
export function BestGame({
  match,
  member,
  staticData,
}: {
  match: FeedMatch
  member: FeedMember
  staticData?: StaticData
}) {
  const slug = staticData?.champions?.[String(member.championId)]?.slug
  const splash = championSplash(slug)
  const role = positionLabel(member.teamPosition)
  // The six slots without their holes, the trinket after them.
  const items = [...member.items.slice(0, 6).filter(Boolean), ...member.items.slice(6, 7).filter(Boolean)]
  const figures = [
    { label: 'Score', value: `${member.kills} / ${member.deaths} / ${member.assists}` },
    { label: 'KDA', value: kda(member.kills, member.deaths, member.assists) },
    { label: 'CS', value: String(member.cs) },
  ]
  return (
    <section aria-label="Best game of the day" className="panel flex flex-col overflow-hidden @[620px]:min-h-[196px] @[620px]:flex-row">
      <div className="relative h-[150px] shrink-0 overflow-hidden bg-panel-raised @[620px]:h-auto @[620px]:w-[38%]">
        {splash && (
          <img
            src={splash}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full max-w-none object-cover object-[30%_20%]"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-4 p-5">
        <div className="flex flex-col gap-1">
          <span className="text-[14px] font-medium text-ink-muted">Best game of the day</span>
          <span className="truncate text-[22px] leading-tight font-bold text-ink">{member.displayName}</span>
          <span className="text-[15px] font-medium text-ink-muted">
            {member.championName}
            {role && `, ${role}`}, {member.win ? 'won' : 'lost'} in {duration(match.gameDuration)}
          </span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <dl className="flex gap-6">
            {figures.map((figure) => (
              <div key={figure.label} className="flex flex-col-reverse">
                <dt className="text-[14px] font-medium text-ink-muted">{figure.label}</dt>
                <dd className="tnum text-[20px] leading-tight font-bold whitespace-nowrap text-ink">{figure.value}</dd>
              </div>
            ))}
          </dl>
          <ItemRow items={items} staticData={staticData} slotClassName="size-[30px] !rounded-[6px]" />
        </div>
      </div>
    </section>
  )
}

/**
 * Who played on the day: every game in order as its champion, underlined by
 * the result, then the record and the LP. A losing run reads at a glance.
 */
export function WhoPlayed({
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
    <section aria-labelledby="who-played" className="panel px-5 pt-4 pb-1.5">
      <h2 id="who-played" className="flex min-h-7 items-center text-[18px] font-bold text-ink">
        Who played
      </h2>
      <div aria-hidden className="hidden h-8 items-center gap-4 text-[13px] font-medium text-ink-muted @[620px]:flex">
        <span className="w-[160px]">Player</span>
        <span className="flex-1">Games in order</span>
        <span className="w-[72px] text-right">Won–lost</span>
        <span className="w-[56px] text-right">KDA</span>
        {byLp && <span className="w-[56px] text-right">LP</span>}
      </div>
      <ol className="divide-y divide-line">
        {ordered.map((standing) => (
          <li key={standing.memberSlug}>
            <Link
              to="/$group/players/$member"
              params={{ group, member: standing.memberSlug }}
              search={{ scope }}
              className="group flex min-h-[56px] flex-wrap items-center gap-x-4 gap-y-2 py-2.5"
            >
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink group-hover:text-link @[620px]:w-[160px] @[620px]:flex-none">
                {standing.displayName}
              </span>
              <span className="order-last flex basis-full flex-wrap gap-1.5 @[620px]:order-none @[620px]:min-w-0 @[620px]:flex-1 @[620px]:basis-0">
                {standing.results.map((result) => (
                  <span
                    key={result.matchId}
                    className={`rounded-[6px] border-b-[3px] ${
                      result.remake ? 'border-line-strong' : result.win ? 'border-win' : 'border-loss'
                    }`}
                  >
                    <ChampionIcon
                      championId={result.championId}
                      championName={result.championName}
                      staticData={staticData}
                      size={30}
                      className="!rounded-t-[6px] !rounded-b-none"
                    />
                    <span className="sr-only">{result.remake ? 'remade' : result.win ? 'won' : 'lost'}</span>
                  </span>
                ))}
              </span>
              <span className="tnum shrink-0 text-right text-[15px] font-medium text-ink @[620px]:w-[72px]">
                {standing.wins}–{standing.losses}
              </span>
              <span className="tnum hidden w-[56px] shrink-0 text-right text-[15px] font-medium text-ink-muted @[620px]:block">
                {kda(standing.kills, standing.deaths, standing.assists)}
              </span>
              {standing.lp !== null && (
                <span className={`tnum w-[56px] shrink-0 text-right text-[16px] font-bold ${lpTone(standing.lp)}`}>
                  {signed(standing.lp)}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** How close to losing LP an account must be to make the list. */
const DECAY_SOON_DAYS = 7

/** Lines shown; the ladder on the Players page has everyone. */
const DECAY_SHOWN = 6

/**
 * The accounts that lose LP soon unless they play, the nearest first. Those
 * already losing it come after: often parked accounts, which would otherwise
 * hide the player who can still save theirs tonight.
 */
export function decaySoon(members: GroupMember[], scope: QueueScope) {
  return members
    .flatMap((member) => {
      const rank = member.ranks.find((entry) => entry.queueType === rankedQueueFor(scope))
      if (!rank?.decay) return []
      const days = rank.decay.inactive ? 0 : rank.decay.daysLeft
      return days <= DECAY_SOON_DAYS ? [{ member, rank, decay: rank.decay, days }] : []
    })
    .sort((a, b) => Number(a.days === 0) - Number(b.days === 0) || a.days - b.days)
}

/** Who has to play this week to keep their LP. Nothing at all when nobody does. */
export function DecaySoonPanel({
  members,
  group,
  scope,
  version,
}: {
  members: GroupMember[]
  group: string
  scope: QueueScope
  version?: string | null
}) {
  const soon = decaySoon(members, scope)
  if (soon.length === 0) return null
  return (
    <section aria-labelledby="decay-soon" className="panel px-5 pt-4 pb-1.5">
      <h2 id="decay-soon" className="flex min-h-7 items-center text-[18px] font-bold text-ink">
        Decay
      </h2>
      <ul className="mt-1 divide-y divide-line">
        {soon.slice(0, DECAY_SHOWN).map(({ member, rank, decay, days }) => {
          const icon = profileIcon(version ?? null, member.accounts[0]?.profileIconId ?? null)
          return (
            <li key={member.slug}>
              <Link
                to="/$group/players/$member"
                params={{ group, member: member.slug }}
                search={{ scope }}
                className="group flex min-h-[56px] items-center gap-3 py-2"
              >
                {icon ? (
                  <img src={icon} alt="" aria-hidden width={32} height={32} loading="lazy" className="size-8 shrink-0 rounded-[8px]" />
                ) : (
                  <span aria-hidden className="size-8 shrink-0 rounded-[8px] bg-line-strong" />
                )}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold text-ink group-hover:text-link">{member.displayName}</span>
                  <span className="truncate text-[13px] font-medium text-ink-muted">{rankLabel(rank)}</span>
                </span>
                <span className={`tnum shrink-0 text-[15px] font-bold ${days <= DECAY_URGENT_DAYS ? 'text-loss' : 'text-ink'}`}>
                  {days === 0 ? `−${decay.lpPerDay} LP a day` : `${days} ${days === 1 ? 'day' : 'days'}`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
      {soon.length > DECAY_SHOWN && (
        <Link
          to="/$group/players"
          params={{ group }}
          search={{ scope }}
          className="flex h-11 items-center gap-2 border-t border-line text-[15px] font-semibold text-link hover:text-ink"
        >
          {soon.length - DECAY_SHOWN} more on the ladder
          <ChevronRightIcon className="size-[17px]" aria-hidden />
        </Link>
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
    <section aria-labelledby={`road-${board.event.key}`} className="panel flex flex-col gap-4 px-5 pt-4 pb-2">
      <h2 id={`road-${board.event.key}`} className="flex h-7 items-center justify-between gap-3">
        <span className="text-[18px] font-bold text-ink">Road to {board.event.name}</span>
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
            <div aria-hidden className="relative h-1.5 rounded-[3px] bg-panel-raised">
              <span className="absolute -top-[3px] left-1/2 h-3 w-0.5 -translate-x-1/2 bg-ink-muted" />
              {team.lpGained !== 0 && (
                <span
                  className={`absolute top-0 h-1.5 rounded-[3px] ${team.lpGained > 0 ? 'bg-win' : 'bg-loss'}`}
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
