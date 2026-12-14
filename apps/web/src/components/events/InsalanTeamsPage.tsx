import { Link, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { QueueScope } from '@pasen/shared'

import { StatTile } from '@/components/StatTile'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type InsalanPlayer, type InsalanTeamsBoard } from '@/lib/api'
import { dpmUrl, rankLabel, tierColor, tierCrest, timeAgo } from '@/lib/format'
import { countdownClock, playersLadder, recordLabel, statusLabel } from '@/lib/insalan'
import { pointsLabel } from '@/lib/ladder'
import { tierOfPoints } from '@/lib/les'

type Team = InsalanTeamsBoard['teams'][number]
type View = 'teams' | 'players'

/**
 * Every team registered for INSALAN, ranked by its starters' average Solo/Duo
 * elo, with each player's rank; or every player in one ladder. Read from what
 * Pasen stored on its last pass over insalan.fr and Riot.
 */
export function InsalanTeamsPage({ group }: { group: string }) {
  const { scope } = useSearch({ from: '/$group' })
  const [view, setView] = useState<View>('teams')
  const { data: board, isPending, isError } = useQuery({
    queryKey: ['insalan-teams', group],
    queryFn: () => api.insalanTeams(group),
    // Fetch again just after the worker's next pass, and every half-minute
    // while that pass runs, so the countdown never sits on "updating".
    refetchInterval: (query) => {
      const next = query.state.data?.tournament.nextCheckAt
      if (!next) return 10 * 60_000
      const left = Date.parse(next) - Date.now()
      return left > 0 ? Math.min(left + 45_000, 10 * 60_000) : 30_000
    },
  })

  if (isPending) return <Skeleton className="h-[520px]" />
  if (isError || !board) {
    return (
      <p className="border-l-2 border-loss bg-panel px-4 py-3 text-[13px] text-ink-muted">
        Could not load the INSALAN teams. Reload the page in a moment.
      </p>
    )
  }

  const { tournament, teams } = board
  const ranked = teams.flatMap((team) => team.players).filter((player) => player.points !== null)
  const best = playersLadder(teams)[0]
  const field = teams.filter((team) => team.averagePoints !== null)
  const fieldAverage = field.length
    ? Math.round(field.reduce((total, team) => total + (team.averagePoints ?? 0), 0) / field.length)
    : null
  const ours = teams.filter((team) => team.ours)

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-l-2 border-accent bg-panel px-5 py-5">
        <div className="space-y-1.5">
          <p className="text-[11px] uppercase tracking-[0.18em] text-accent">INSALAN · Couronne de Bretagne</p>
          <h1 className="display text-[34px] font-bold uppercase leading-none tracking-[0.03em] text-ink">
            {tournament.teams} team{tournament.teams === 1 ? '' : 's'} registered
          </h1>
          <p className="max-w-[62ch] text-[13px] text-ink-muted">
            Ranked by their starters' average Solo/Duo elo; substitutes are listed but do not count.{' '}
            {tournament.checkedAt ? `Ranks read ${timeAgo(tournament.checkedAt)}.` : 'Ranks not read yet.'}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {tournament.nextCheckAt && <NextRefresh at={tournament.nextCheckAt} />}
          <a
            href={tournament.page}
            target="_blank"
            rel="noreferrer"
            className="tap text-[12.5px] text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            insalan.fr teams ↗
          </a>
        </div>
      </header>

      {teams.length === 0 ? (
        <p className="bg-panel px-4 py-3 text-[13px] text-ink-muted">
          No team read from insalan.fr yet. The list is refreshed every three hours.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatTile label="Validated teams" value={tournament.validatedTeams} detail={`of ${tournament.teams}`} tone="accent" />
            <StatTile
              label="Field average"
              value={fieldAverage === null ? '—' : <PointsValue points={fieldAverage} />}
              detail={`${field.length} teams with a rank`}
            />
            <StatTile
              label="Highest player"
              value={
                best?.points != null && best.tier ? (
                  <span style={{ color: tierColor(best.tier) }}>
                    {rankLabel({ tier: best.tier, rank: best.rank, leaguePoints: best.leaguePoints ?? 0 })}
                  </span>
                ) : (
                  '—'
                )
              }
              detail={best?.points != null ? best.riotId : undefined}
            />
            <StatTile
              label="Our teams"
              value={ours.length ? ours.map((team) => (team.place ? `#${team.place}` : '—')).join(' · ') : '—'}
              detail={`${ranked.length} of ${tournament.players} players ranked`}
              tone="win"
            />
          </div>

          <div role="radiogroup" aria-label="Show" className="flex flex-wrap gap-1.5">
            {(
              [
                ['teams', 'Teams ranking'],
                ['players', 'Players ladder'],
              ] as [View, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={view === value}
                onClick={() => setView(value)}
                className={`cut-tab tap display px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] transition-colors ${
                  view === value ? 'bg-accent text-on-accent' : 'bg-panel-raised text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {view === 'teams' ? (
            <ol className="space-y-3">
              {teams.map((team) => (
                <TeamCard key={team.externalId} team={team} group={group} scope={scope} />
              ))}
            </ol>
          ) : (
            <PlayersLadder teams={teams} group={group} scope={scope} />
          )}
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

  return (
    <div className="text-right" aria-live="off">
      <div className="text-[10px] uppercase tracking-[0.13em] text-ink-dim">Next update</div>
      <div className="display tnum text-[24px] font-semibold leading-none text-accent">
        {clock ?? <span className="text-[15px] text-ink-muted">Updating…</span>}
      </div>
    </div>
  )
}

function PointsValue({ points }: { points: number }) {
  return <span style={{ color: tierColor(tierOfPoints(points)) }}>{pointsLabel(points)}</span>
}

function TeamCard({ team, group, scope }: { team: Team; group: string; scope: QueueScope }) {
  return (
    <li className={`border bg-panel ${team.ours ? 'border-accent' : 'border-line'}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
        <span
          className={`display tnum w-9 shrink-0 text-[24px] font-bold leading-none ${team.place === 1 ? 'text-accent' : 'text-ink-dim'}`}
        >
          {team.place ? `#${team.place}` : '—'}
        </span>
        <div className="min-w-[10rem] flex-1">
          <h2 className="display flex flex-wrap items-center gap-2 text-[18px] font-bold uppercase leading-tight tracking-[0.04em] text-ink">
            {team.name}
            {team.ours && (
              <span className="display bg-accent px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.12em] text-on-accent">
                Ours
              </span>
            )}
          </h2>
          <p className="text-[12px] text-ink-dim">
            {team.validated ? 'Validated' : 'Awaiting validation'} · {team.starters} starter
            {team.starters === 1 ? '' : 's'}
            {team.players.length > team.starters && ` + ${team.players.length - team.starters} sub`}
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-[0.13em] text-ink-dim">Average elo</div>
          <div className="display tnum text-[18px] font-semibold">
            {team.averagePoints === null ? (
              <span className="text-ink-dim">Nobody ranked</span>
            ) : (
              <PointsValue points={team.averagePoints} />
            )}
          </div>
          {team.averagePoints !== null && team.rankedPlayers < team.starters && (
            <div className="text-[11px] text-ink-dim">
              {team.rankedPlayers}/{team.starters} starters ranked
            </div>
          )}
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {team.players.map((player) => (
          <PlayerRow key={player.riotId} player={player} group={group} scope={scope} />
        ))}
      </ul>
    </li>
  )
}

function PlayerRow({
  player,
  group,
  scope,
  place,
  team,
}: {
  player: InsalanPlayer
  group: string
  scope: QueueScope
  place?: number | null
  team?: { name: string; ours: boolean }
}) {
  const crest = tierCrest(player.tier)
  const record = recordLabel(player)
  // The name opens the player's dpm.lol page; a member also gets their Pasen profile.
  const dpm = dpmUrl(player.riotId)
  const name = dpm ? (
    <a
      href={dpm}
      target="_blank"
      rel="noreferrer"
      title={`${player.riotId} on dpm.lol`}
      className="underline-offset-4 hover:text-accent hover:underline"
    >
      {player.riotId}
    </a>
  ) : (
    player.riotId
  )
  const profile = player.memberSlug && (
    <Link
      to="/$group/players/$member"
      params={{ group, member: player.memberSlug }}
      search={{ scope }}
      aria-label={`${player.riotId} on Pasen`}
      className="ml-1.5 rounded-[3px] border border-line px-1 align-middle text-[9.5px] uppercase tracking-[0.08em] text-ink-muted transition-colors hover:border-accent hover:text-accent"
    >
      Pasen
    </Link>
  )

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
      {place !== undefined && (
        <span className={`display tnum w-7 shrink-0 text-[15px] font-semibold ${place === 1 ? 'text-accent' : 'text-ink-dim'}`}>
          {place ?? ''}
        </span>
      )}
      <span className="flex size-7 shrink-0 items-center justify-center">
        {crest && <img src={crest} alt="" width={26} height={26} loading="lazy" />}
      </span>
      <div className="min-w-[9rem] flex-1">
        <div className="truncate text-[14px] font-medium text-ink">
          {name}
          {profile}
          {player.isCaptain && (
            <span className="ml-1.5 text-[11px] text-accent" title="Captain">
              ★
            </span>
          )}
          {player.role === 'substitute' && (
            <span className="ml-1.5 bg-panel-raised px-1 py-0.5 text-[10px] uppercase tracking-[0.1em] text-ink-dim">
              Sub
            </span>
          )}
        </div>
        {team && (
          <div className={`truncate text-[11.5px] ${team.ours ? 'text-accent' : 'text-ink-dim'}`}>{team.name}</div>
        )}
      </div>
      <div className="ml-auto text-right">
        {player.status === 'ranked' && player.tier ? (
          <>
            <div className="tnum text-[13.5px] font-semibold" style={{ color: tierColor(player.tier) }}>
              {rankLabel({ tier: player.tier, rank: player.rank, leaguePoints: player.leaguePoints ?? 0 })}
            </div>
            {record && <div className="tnum text-[11px] text-ink-dim">{record}</div>}
          </>
        ) : (
          <div
            className={`text-[12px] ${player.status === 'not-found' || player.status === 'invalid' ? 'text-loss' : 'text-ink-muted'}`}
          >
            {statusLabel(player)}
          </div>
        )}
      </div>
    </li>
  )
}

function PlayersLadder({ teams, group, scope }: { teams: Team[]; group: string; scope: QueueScope }) {
  const ladder = playersLadder(teams)
  let place = 0
  return (
    <section className="space-y-2">
      <h2 className="text-[11px] uppercase tracking-[0.15em] text-ink-dim">Every player, by Solo/Duo rank</h2>
      <ul className="divide-y divide-line border border-line bg-panel">
        {ladder.map((player) => (
          <PlayerRow
            key={`${player.team.externalId}-${player.riotId}`}
            player={player}
            group={group}
            scope={scope}
            place={player.points === null ? null : ++place}
            team={player.team}
          />
        ))}
      </ul>
    </section>
  )
}
