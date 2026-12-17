import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeftIcon } from 'lucide-react'
import { toast } from 'sonner'

import { RoleCard } from '@/components/roulette/RoleCard'
import { TeamEditor } from '@/components/roulette/TeamEditor'
import { useShellTools } from '@/components/layout/shell'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type RouletteCard, type RouletteSide, type RouletteView } from '@/lib/api'
import { useStaticData } from '@/lib/ddragon'
import { laneGap, pointsLabel, teamAverage } from '@/lib/ladder'
import { ROLES, discordText, holdReveal, revealOrder, revealedCount } from '@/lib/roulette'

export const Route = createFileRoute('/$group/roulette')({ component: RoulettePage })

const SIDES: { side: RouletteSide; label: string }[] = [
  { side: 'blue', label: 'Blue side' },
  { side: 'red', label: 'Red side' },
]

function RoulettePage() {
  const { group } = useParams({ from: '/$group/roulette' })
  const { scope } = useSearch({ from: '/$group' })
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(false)
  const shell = useShellTools()

  const { data: session } = useQuery({ queryKey: ['session'], queryFn: api.session })
  const { data: staticData } = useStaticData()
  const roulette = useQuery({
    queryKey: ['roulette', group],
    queryFn: () => api.roulette(group),
    // Everyone watching sees a draw within two seconds of it being made.
    refetchInterval: 2000,
  })
  const view = roulette.data
  const lobbyId = view?.lobby?.id
  const { data: cards } = useQuery({
    queryKey: ['roulette-cards', group, lobbyId],
    queryFn: () => api.rouletteCards(group),
    enabled: lobbyId !== undefined,
    // A lobby's players do not change; a new lobby is a new key.
    staleTime: Number.POSITIVE_INFINITY,
  })
  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
    enabled: Boolean(session?.admin),
  })

  // The server's clock, as seen from here: the gap is measured on every poll.
  const offset = view ? Date.parse(view.serverTime) - roulette.dataUpdatedAt : 0
  const count = useRevealCount(view, offset)

  const admin = Boolean(session?.admin)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['roulette', group] })
  const failed = () => toast.error('Could not do that. Are you still signed in?')

  const draw = useMutation({ mutationFn: () => api.drawRoles(group), onSuccess: refresh, onError: failed })
  const save = useMutation({
    mutationFn: (teams: NonNullable<RouletteView['lobby']>['teams']) => api.setRouletteTeams(group, teams),
    onSuccess: () => {
      setEditing(false)
      toast.success('Teams saved.')
      refresh()
    },
    onError: failed,
  })

  if (roulette.isPending) return <Skeleton className="h-[600px] rounded-[12px]" />
  if (roulette.isError || !view) {
    return (
      <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
        Could not load the roulette. It will try again in a moment.
      </p>
    )
  }

  const lobby = view.lobby
  const done = Boolean(view.draw) && count >= revealOrder().length
  const members =
    overview?.members.map((member) => ({
      slug: member.slug,
      displayName: member.displayName,
      riotId: member.accounts[0]?.riotId ?? member.displayName,
    })) ?? []

  const allCards = cards?.cards ?? {}

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex h-10 items-center justify-between gap-3">
        <Link
          to="/$group/customs"
          params={{ group }}
          search={{ scope }}
          className="flex items-center gap-2 text-[15px] font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          Customs
        </Link>
        <span className="hidden min-[900px]:contents">{shell?.search}</span>
      </div>

      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-[28px] leading-tight font-bold text-ink">Role roulette</h1>
          <p className="text-[15px] font-medium text-ink-muted">{lobbyLine(view)}</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {done && (
            <ActionButton
              onClick={() =>
                navigator.clipboard
                  .writeText(discordText(view))
                  .then(() => toast.success('Copied. Paste it in Discord.'))
                  .catch(() => toast.error('Could not copy. Select the names by hand.'))
              }
            >
              Copy for Discord
            </ActionButton>
          )}
          {admin && lobby && (
            <ActionButton onClick={() => setEditing((open) => !open)}>{editing ? 'Close editor' : 'Edit teams'}</ActionButton>
          )}
          {admin && !lobby && !editing && <ActionButton onClick={() => setEditing(true)}>Set teams by hand</ActionButton>}
          {admin && lobby && (
            <ActionButton primary disabled={draw.isPending} onClick={() => draw.mutate()}>
              {view.draw ? 'Reroll' : 'Draw roles'}
            </ActionButton>
          )}
        </div>
      </header>

      {admin && editing && (
        <TeamEditor
          key={lobby?.id ?? 'none'}
          teams={lobby?.teams ?? { blue: [], red: [] }}
          members={members}
          saving={save.isPending}
          onSave={(teams) => save.mutate(teams)}
        />
      )}

      {!lobby ? (
        <p className="max-w-[640px] rounded-[12px] bg-panel px-5 py-4 text-[15px] leading-[1.45] text-ink-muted">
          No lobby yet. Open a custom lobby in League with Pasen Capture running on one of the PCs, and the
          ten players show up here before you press Start{admin ? ', or set the teams by hand.' : '.'}
        </p>
      ) : (
        SIDES.map(({ side, label }, sideIndex) => {
          const average = teamAverage(lobby.teams[side], allCards)
          const order = revealOrder()
          return (
            <section key={side} className={`flex flex-col gap-3.5 ${sideIndex === 1 ? 'pt-2' : ''}`}>
              <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="flex flex-wrap items-baseline gap-x-3">
                  <span className="text-[20px] font-bold text-ink">{label}</span>
                  {average.points !== null && (
                    <span className="text-[15px] font-medium text-ink-muted">
                      {pointsLabel(average.points)} average
                      {average.ranked < average.size && `, ${average.ranked} of ${average.size} ranked`}
                    </span>
                  )}
                </h2>
                {sideIndex === 1 && <TeamGap view={view} cards={allCards} />}
              </div>
              <ul className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 min-[1100px]:grid-cols-5">
                {slotsFor(view, side).map((slot, lane) => {
                  const bothUp =
                    Boolean(view.draw) &&
                    order.findIndex(([s, l]) => s === 'blue' && l === lane) < count &&
                    order.findIndex(([s, l]) => s === 'red' && l === lane) < count
                  const gap = bothUp ? laneGap(view, allCards, lane) : null
                  return (
                    <li key={lane} className="h-[311px]">
                      <RoleCard
                        side={side}
                        seat={slot.seat}
                        card={slot.seat?.puuid ? allCards[slot.seat.puuid] : undefined}
                        role={slot.role}
                        revealed={slot.order !== null && slot.order < count}
                        staticData={staticData}
                        drawn={Boolean(view.draw)}
                        gap={gap ? gap[side] : null}
                      />
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })
      )}
    </div>
  )
}

/**
 * What each card of a side shows. Before a draw: the lobby's players in its
 * own order, face down. After: one card per lane, Top to Support, so lane
 * opponents sit face to face across the two rows.
 */
function slotsFor(view: RouletteView, side: RouletteSide) {
  const seats = view.lobby?.teams[side] ?? []
  if (!view.draw) {
    return seats.map((seat) => ({ seat, role: null, order: null }))
  }
  const order = revealOrder()
  return ROLES.map((role, lane) => {
    const index = view.draw!.roles[side][lane]
    return {
      seat: index === null || index === undefined ? null : (seats[index] ?? null),
      role,
      order: order.findIndex(([s, l]) => s === side && l === lane),
    }
  })
}

function lobbyLine(view: RouletteView): string {
  if (!view.lobby) return 'Waiting for a lobby'
  const at = new Date(view.lobby.updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const from = view.lobby.source === 'capture' ? 'From the League client' : 'Set by hand'
  return view.lobby.stale ? `Last lobby seen at ${at}, ${from.toLowerCase()}` : `${from}, updated ${at}`
}

/** Ticks while cards are still turning, then stops. */
function useRevealCount(view: RouletteView | undefined, offset: number): number {
  const revealAt = view?.draw?.revealAt
  const [now, setNow] = useState(() => Date.now())
  const held = useRef<{ drawId: number; count: number } | null>(null)
  const measured = revealAt ? revealedCount(revealAt, offset, now) : 0
  if (view?.draw) held.current = holdReveal(held.current, view.draw.id, measured)
  const count = view?.draw ? held.current!.count : 0

  useEffect(() => {
    if (!revealAt || count >= revealOrder().length) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [revealAt, count])

  return count
}

function ActionButton({
  children,
  onClick,
  disabled,
  primary,
}: {
  children: string
  onClick: () => void
  disabled?: boolean
  primary?: boolean
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`tap flex h-10 items-center rounded-[8px] px-4 text-[15px] transition-colors disabled:opacity-60 ${
        primary ? 'bg-accent font-bold text-on-accent hover:opacity-90' : 'bg-panel font-semibold text-ink hover:bg-panel-raised'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * The two teams against each other: the gap between their average ranks.
 * Teams are made in the lobby before any draw, so it shows as soon as the
 * lobby does.
 */
function TeamGap({ view, cards }: { view: RouletteView; cards: Record<string, RouletteCard> }) {
  if (!view.lobby) return null
  const blue = teamAverage(view.lobby.teams.blue, cards).points
  const red = teamAverage(view.lobby.teams.red, cards).points
  if (blue === null || red === null) return null
  const gap = blue - red
  return (
    <p className="tnum flex items-center gap-2.5 text-[15px]">
      <span className="font-bold text-ink">{Math.abs(gap).toLocaleString('en-GB')} LP apart</span>
      <span className="font-medium text-ink-muted">
        {gap === 0 ? 'Even teams' : gap > 0 ? 'Blue side is higher' : 'Red side is higher'}
      </span>
    </p>
  )
}
