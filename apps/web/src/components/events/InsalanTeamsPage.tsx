import { Link, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { QueueScope } from '@pasen/shared'
import { ArrowUpRightIcon, CheckIcon, ClockIcon, StarIcon } from 'lucide-react'

import { RoleFilterBar } from '@/components/RoleFilterBar'
import { Segmented } from '@/components/player/PlayerPanels'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type InsalanPlayer, type InsalanTeamsBoard } from '@/lib/api'
import { dpmUrl, tierColor, tierCrest, timeAgo } from '@/lib/format'
import { countdownClock, playersLadder, recordLabel, statusLabel } from '@/lib/insalan'
import { pointsLabel } from '@/lib/ladder'
import { tierOfPoints } from '@/lib/les'
import { ROLE_FILTERS, type RoleFilter } from '@/lib/roles'
import { roleIcon } from '@/lib/roulette'

type Team = InsalanTeamsBoard['teams'][number]
type View = 'teams' | 'players'

const APEX = new Set(['MASTER', 'GRANDMASTER', 'CHALLENGER'])

/** "Grandmaster 1929 LP", "Diamond I 43 LP". */
function rankText(player: Pick<InsalanPlayer, 'tier' | 'rank' | 'leaguePoints'>): string | null {
  if (!player.tier) return null
  const upper = player.tier.toUpperCase()
  const name = upper.charAt(0) + upper.slice(1).toLowerCase()
  return `${APEX.has(upper) ? name : `${name} ${player.rank ?? ''}`.trim()} ${player.leaguePoints ?? 0} LP`
}

/** The Riot name without its tag, which the card shows apart. */
function splitRiotId(riotId: string): { name: string; tag: string | null } {
  const [name, tag] = riotId.split('#')
  return { name, tag: tag ?? null }
}

/**
 * Every team registered for INSALAN, ranked by its starters' average Solo/Duo
 * elo: ours first, as full rosters, then the field as cards; or every player
 * in one ladder. Read from what Pasen stored on its last pass over insalan.fr
 * and Riot.
 */
export function InsalanTeamsPage({ group }: { group: string }) {
  const { scope } = useSearch({ from: '/$group' })
  const [view, setView] = useState<View>('teams')
  const { data: board, isPending, isError } = useQuery({
    queryKey: ['insalan-teams', group],
    queryFn: () => api.insalanTeams(group),
    refetchInterval: (query) => {
      const next = query.state.data?.tournament.nextCheckAt
      if (!next) return 10 * 60_000
      const left = Date.parse(next) - Date.now()
      return left > 0 ? Math.min(left + 45_000, 10 * 60_000) : 30_000
    },
  })

  if (isPending) return <Skeleton className="h-[520px] rounded-[12px]" />
  if (isError || !board) {
    return (
      <p className="panel px-5 py-4 text-[15px] text-ink-muted">
        Could not load the INSALAN teams. Reload the page in a moment.
      </p>
    )
  }

  const { tournament, teams } = board
  const field = teams.filter((team) => team.averagePoints !== null)
  const fieldAverage = field.length
    ? Math.round(field.reduce((total, team) => total + (team.averagePoints ?? 0), 0) / field.length)
    : null
  const ours = teams.filter((team) => team.ours)
  const others = teams.filter((team) => !team.ours)
  const othersValidated = others.filter((team) => team.validated).length

  const summary = [
    `${tournament.validatedTeams} of ${tournament.teams} teams validated`,
    fieldAverage !== null && `average ${pointsLabel(fieldAverage)}`,
    tournament.checkedAt ? `ranks read ${timeAgo(tournament.checkedAt)}` : 'ranks not read yet',
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-[19px] font-bold text-ink">
            {ours.length > 0
              ? `Our ${ours.length === 1 ? 'team' : `${ours.length} teams`} in the Couronne de Bretagne`
              : `${tournament.teams} ${tournament.teams === 1 ? 'team' : 'teams'} in the Couronne de Bretagne`}
          </h2>
          <p className="text-[14px] font-medium text-ink-muted">
            {summary}
            {tournament.nextCheckAt && <NextRefresh at={tournament.nextCheckAt} />}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <a
            href={tournament.page}
            target="_blank"
            rel="noreferrer"
            className="flex h-10 items-center gap-1.5 px-2 text-[15px] font-semibold text-link hover:text-ink"
          >
            insalan.fr
            <ArrowUpRightIcon className="size-4" aria-hidden />
          </a>
          <Segmented
            label="Show"
            options={[
              { value: 'teams', label: 'Teams' },
              { value: 'players', label: 'Players' },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>

      {teams.length === 0 ? (
        <p className="panel px-5 py-4 text-[15px] text-ink-muted">
          No team read from insalan.fr yet. The list is refreshed once a day.
        </p>
      ) : view === 'players' ? (
        <PlayersLadder teams={teams} group={group} scope={scope} />
      ) : (
        <>
          {ours.length > 0 && (
            <ol className="flex flex-col gap-3.5">
              {ours.map((team) => (
                <Roster key={team.externalId} team={team} group={group} scope={scope} />
              ))}
            </ol>
          )}

          {others.length > 0 && (
            <>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <h2 className="text-[19px] font-bold text-ink">
                  {ours.length > 0
                    ? `${others.length} other ${others.length === 1 ? 'team' : 'teams'}`
                    : 'Every team'}
                </h2>
                <span className="text-[15px] font-medium text-ink-muted">
                  {othersValidated === 0
                    ? 'All awaiting validation'
                    : `${othersValidated} of ${others.length} validated`}
                </span>
              </div>
              <ol className="grid gap-3.5 sm:grid-cols-2 min-[1100px]:grid-cols-3 min-[1300px]:grid-cols-4">
                {others.map((team) => (
                  <TeamCard key={team.externalId} team={team} />
                ))}
              </ol>
            </>
          )}
          <p className="text-[14px] font-medium text-ink-muted">
            Ranked by their starters' average Solo/Duo elo; substitutes are listed but do not count.
          </p>
        </>
      )}
    </div>
  )
}

/** Time to the worker's next pass over insalan.fr and Riot, ticking every second. */
function NextRefresh({ at }: { at: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const clock = countdownClock(at, now)
  return <span aria-live="off">{clock ? `, next update in ${clock}` : ', updating…'}</span>
}

function AverageLine({ team, size = 22 }: { team: Team; size?: number }) {
  const tier = team.averagePoints === null ? null : tierOfPoints(team.averagePoints)
  const crest = tierCrest(tier)
  return (
    <span className="flex items-center gap-2">
      {crest && <img src={crest} alt="" aria-hidden width={size} height={size} style={{ width: size, height: size }} />}
      <span className="text-[14px] font-semibold text-ink">
        {team.averagePoints === null ? 'Nobody ranked' : `${pointsLabel(team.averagePoints)} average`}
      </span>
    </span>
  )
}

/** One of our teams: its place, average and status on the left, a card per player. */
function Roster({ team, group, scope }: { team: Team; group: string; scope: QueueScope }) {
  return (
    <li className="flex flex-col overflow-hidden panel min-[1100px]:min-h-[236px] min-[1100px]:flex-row">
      <div className="flex shrink-0 flex-col justify-between gap-4 p-5 min-[1100px]:w-[220px]">
        <div className="flex gap-2.5">
          <span className="tnum pt-[3px] text-[16px] font-bold text-ink-muted">{team.place ?? '–'}</span>
          <h3 className="text-[20px] leading-[1.2] font-bold text-ink">{team.name}</h3>
        </div>
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-col gap-0.5">
            <AverageLine team={team} />
            <span className="pl-[30px] text-[13px] font-medium text-ink-muted">
              {team.rankedPlayers} of {team.starters} starters ranked
            </span>
          </div>
          <span className="flex items-center gap-2 text-[15px] font-medium text-ink">
            <span className="flex w-[22px] justify-center">
              {team.validated ? (
                <CheckIcon className="size-[18px] text-win" aria-hidden />
              ) : (
                <ClockIcon className="size-[18px] text-ink-muted" aria-hidden />
              )}
            </span>
            {team.validated ? 'Validated' : 'Awaiting validation'}
          </span>
        </div>
      </div>
      <ul className="grid flex-1 grid-cols-2 gap-0.5 sm:grid-cols-3 min-[1300px]:grid-cols-5">
        {team.players.map((player) => (
          <PlayerCard key={player.riotId} player={player} group={group} scope={scope} />
        ))}
      </ul>
    </li>
  )
}

function PlayerCard({ player, group, scope }: { player: InsalanPlayer; group: string; scope: QueueScope }) {
  const crest = tierCrest(player.tier)
  const { name, tag } = splitRiotId(player.riotId)
  const rank = player.status === 'ranked' ? rankText(player) : null
  const record = recordLabel(player)
  const dpm = dpmUrl(player.riotId)
  return (
    <li className="flex min-w-0 flex-col bg-ground/40">
      <div className="flex h-[96px] items-center justify-center bg-panel-raised/60 min-[1100px]:h-[128px]">
        {crest ? (
          <img src={crest} alt="" aria-hidden width={64} height={64} className="size-16 opacity-90" />
        ) : (
          <span className="text-[13px] font-medium text-ink-muted">{statusLabel(player)}</span>
        )}
      </div>
      <span className="h-[3px]" style={{ backgroundColor: player.tier ? tierColor(player.tier) : 'var(--color-line)' }} />
      <div className="flex min-w-0 flex-col gap-1 px-3 pt-[11px] pb-3">
        <span className="flex min-w-0 items-center gap-1.5">
          {dpm ? (
            <a
              href={dpm}
              target="_blank"
              rel="noreferrer"
              title={`${player.riotId} on dpm.lol`}
              className="truncate text-[15px] font-bold text-ink hover:text-link"
            >
              {name}
            </a>
          ) : (
            <span className="truncate text-[15px] font-bold text-ink">{name}</span>
          )}
          {player.isCaptain && <StarIcon className="size-3.5 shrink-0 fill-accent text-accent" aria-label="Captain" />}
        </span>
        <span className="flex items-center gap-2 text-[13px] font-medium text-ink-muted">
          {tag && `#${tag}`}
          {player.role === 'substitute' && <span className="rounded-[4px] bg-panel-raised px-1.5 text-[12px] font-semibold">Sub</span>}
          {player.memberSlug && (
            <Link
              to="/$group/players/$member"
              params={{ group, member: player.memberSlug }}
              search={{ scope }}
              className="font-semibold text-link hover:text-ink"
            >
              Pasen
            </Link>
          )}
        </span>
        <span className="truncate text-[14px] font-semibold text-ink">{rank ?? statusLabel(player)}</span>
        {rank && record && <span className="text-[13px] font-medium text-ink-muted">{record}</span>}
      </div>
    </li>
  )
}

/** Marks a team insalan.fr lists but has not validated yet. */
function AwaitingValidation({ className = '' }: { className?: string }) {
  return (
    <span
      title="Registered on insalan.fr, awaiting validation"
      className={`flex shrink-0 items-center gap-1 rounded-[4px] bg-panel-raised px-1.5 py-0.5 text-[12px] font-semibold text-ink-muted ${className}`}
    >
      <ClockIcon className="size-3" aria-hidden />
      Not validated
    </span>
  )
}

/** A team of the field: place, name, average, and its players' ranks. */
function TeamCard({ team }: { team: Team }) {
  return (
    <li className="flex min-w-0 flex-col gap-2 panel px-4 py-[15px]">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="tnum text-[16px] font-bold text-ink-muted">{team.place ?? '–'}</span>
        <span className="truncate text-[16px] font-bold text-ink">{team.name}</span>
        {!team.validated && <AwaitingValidation className="ml-auto" />}
      </span>
      <AverageLine team={team} size={20} />
      <span className="h-px bg-line" />
      <ul className="flex flex-col gap-2">
        {team.players.map((player) => (
          <li key={player.riotId} className="flex min-h-[18px] items-center justify-between gap-3 text-[14px]">
            <span className="truncate font-medium text-ink">
              {splitRiotId(player.riotId).name}
              {player.role === 'substitute' && <span className="ml-1.5 text-ink-muted">(sub)</span>}
            </span>
            <span className="shrink-0 font-medium text-ink-muted">
              {(player.status === 'ranked' && rankText(player)) || statusLabel(player)}
            </span>
          </li>
        ))}
      </ul>
    </li>
  )
}

function PlayersLadder({ teams, group, scope }: { teams: Team[]; group: string; scope: QueueScope }) {
  const [role, setRole] = useState<RoleFilter>('ALL')
  const ladder = playersLadder(teams, role)
  const everyone = teams.flatMap((team) => team.players)
  const unknown = everyone.filter((player) => player.lane === null).length
  let place = 0
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <RoleFilterBar value={role} onChange={setRole} />
        <p className="text-[14px] font-medium text-ink-muted">
          Role played most in the last 10 ranked games
          {unknown > 0 && `, unknown for ${unknown} of ${everyone.length} players`}
        </p>
      </div>
      {ladder.length === 0 ? (
        <p className="panel px-5 py-4 text-[15px] text-ink-muted">No player known in this role yet.</p>
      ) : (
        <section className="overflow-x-auto panel px-5 pt-2.5 pb-2">
          <div className="min-w-[640px]">
            <div className="flex h-7 items-center gap-5 text-[13px] font-medium text-ink-muted">
              <span className="w-[28px] shrink-0" />
              <span className="flex-1">Player</span>
              <span className="w-[220px] shrink-0">Team</span>
              <span className="w-[200px] shrink-0 text-right font-bold text-ink">Solo/Duo rank</span>
            </div>
            <ol className="divide-y divide-line">
              {ladder.map((player) => {
                const crest = tierCrest(player.tier)
                const rank = player.status === 'ranked' ? rankText(player) : null
                const dpm = dpmUrl(player.riotId)
                return (
                  <li key={`${player.team.externalId}-${player.riotId}`} className="flex min-h-14 items-center gap-5 py-2">
                    <span className="tnum w-[28px] shrink-0 text-[15px] font-medium text-ink-muted">
                      {player.points === null ? '' : ++place}
                    </span>
                    <span className="flex min-w-0 flex-1 items-center gap-2.5">
                      <LaneIcon player={player} />
                      <span className="flex size-[26px] shrink-0 items-center justify-center">
                        {crest && <img src={crest} alt="" aria-hidden width={24} height={24} />}
                      </span>
                      {dpm ? (
                        <a href={dpm} target="_blank" rel="noreferrer" className="truncate text-[15px] font-semibold text-ink hover:text-link">
                          {player.riotId}
                        </a>
                      ) : (
                        <span className="truncate text-[15px] font-semibold text-ink">{player.riotId}</span>
                      )}
                      {player.memberSlug && (
                        <Link
                          to="/$group/players/$member"
                          params={{ group, member: player.memberSlug }}
                          search={{ scope }}
                          className="shrink-0 text-[13px] font-semibold text-link hover:text-ink"
                        >
                          Pasen
                        </Link>
                      )}
                    </span>
                    <span className="flex w-[220px] shrink-0 items-center gap-2">
                      <span className={`truncate text-[15px] font-medium ${player.team.ours ? 'text-link' : 'text-ink-muted'}`}>
                        {player.team.name}
                      </span>
                      {!player.team.validated && <AwaitingValidation />}
                    </span>
                    <span className="flex w-[200px] shrink-0 flex-col items-end">
                      <span className={`text-[15px] font-semibold ${rank ? 'text-ink' : 'text-ink-muted'}`}>{rank ?? statusLabel(player)}</span>
                      {rank && recordLabel(player) && (
                        <span className="text-[13px] font-medium text-ink-muted">{recordLabel(player)}</span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ol>
          </div>
        </section>
      )}
    </>
  )
}

/** The lane a player plays most, with how sure that is on hover. */
function LaneIcon({ player }: { player: InsalanPlayer }) {
  const role = ROLE_FILTERS.find((filter) => filter.key === player.lane)
  return (
    <span className="flex size-[18px] shrink-0 items-center justify-center">
      {role?.icon && (
        <img
          src={roleIcon(role.icon as Parameters<typeof roleIcon>[0])}
          alt={role.label}
          title={`${role.label} in ${player.laneGames} of the last ${player.laneSample} ranked games`}
          width={18}
          height={18}
          className="opacity-80"
        />
      )}
    </span>
  )
}
