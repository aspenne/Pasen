import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon, SearchIcon, Volume2Icon, VolumeXIcon } from 'lucide-react'
import { type DraftRole, type DraftSide, type QueueScope } from '@pasen/shared'

import { RoleFilterBar } from '@/components/RoleFilterBar'
import { useDraftSound } from '@/hooks/useDraftSound'
import { api, ApiError, type CoinFace, type DraftView, type StaticData } from '@/lib/api'
import { championIcon, useStaticData } from '@/lib/ddragon'
import {
  bansOf,
  justLocked,
  lockError,
  picksByRole,
  previewLane,
  readSeat,
  readToss,
  seatStillHeld,
  secondsLeft,
  turnLabel,
  tossScreen,
  writeSeat,
  writeToss,
} from '@/lib/draft'
import { searchChampions, type ChampionEntry } from '@/lib/fearless'
import { matchesRole, type RoleFilter } from '@/lib/roles'
import { ROLES, roleIcon } from '@/lib/roulette'

export const Route = createFileRoute('/$group/draft')({ component: DraftPage })

const SIDE_NAME: Record<DraftSide, string> = { blue: 'Blue', red: 'Red' }

type Seat = { side: DraftSide; token: string }
type Roster = Record<DraftSide, Partial<Record<DraftRole, string>>>
type Preview = { side: DraftSide; championId: number; lane: DraftRole | null } | null

/**
 * A champion select laid out like one: Blue's five picks down the left, Red's
 * down the right, the pool in the middle, each side's bans under its picks.
 * Every screen polls once a second, so a hover or a lock shows everywhere
 * almost at once.
 */
function DraftPage() {
  const { group } = useParams({ from: '/$group/draft' })
  const { scope } = useSearch({ from: '/$group' })
  const queryClient = useQueryClient()
  const { data: staticData } = useStaticData()
  const { data: session } = useQuery({ queryKey: ['session'], queryFn: api.session })
  const draftQuery = useQuery({
    queryKey: ['draft', group],
    queryFn: async () => (await api.currentDraft(group)) ?? null,
    refetchInterval: 1000,
  })
  // Same key as the fearless page. Polled, so starting a night elsewhere clears the warning here.
  const { data: fearless, isPending: fearlessPending } = useQuery({
    queryKey: ['fearless', group],
    queryFn: () => api.fearless(group),
    refetchInterval: 10_000,
  })
  const { data: roulette } = useQuery({
    queryKey: ['roulette', group],
    queryFn: () => api.roulette(group),
    refetchInterval: 5000,
  })

  const draft = draftQuery.data ?? null
  const offset = draft ? Date.parse(draft.serverTime) - draftQuery.dataUpdatedAt : 0
  const [seat, setSeat] = useState<Seat | null>(null)
  useEffect(() => setSeat(draft ? readSeat(draft.id) : null), [draft?.id])
  // The token of a coin toss this browser called: it proves who called it.
  const [tossToken, setTossToken] = useState<string | null>(null)
  useEffect(() => setTossToken(draft ? readToss(draft.id) : null), [draft?.id])
  // The admin freed this seat: stop playing as that captain, and say so once.
  useEffect(() => {
    if (draft && seat && !seatStillHeld(seat, draft)) {
      writeSeat(draft.id, null)
      setSeat(null)
      toast.info('Your seat was freed.')
    }
  }, [draft?.seats.blue, draft?.seats.red])

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['draft', group] })
  const failed = (error: unknown) =>
    toast.error(error instanceof ApiError && error.status === 409 ? 'Someone was quicker.' : 'That did not go through.')

  const create = useMutation({ mutationFn: () => api.createDraft(group), onSuccess: refresh, onError: failed })
  // Taking a side or calling the coin with no draft open starts one first. If
  // the other captain started it a moment before, this goes in theirs.
  const openDraft = async (): Promise<number> => {
    if (draft && !draft.finishedAt) return draft.id
    try {
      return (await api.createDraft(group)).id
    } catch (error) {
      const current = error instanceof ApiError && error.status === 409 ? await api.currentDraft(group) : null
      if (!current || current.finishedAt) throw error
      return current.id
    }
  }
  const take = useMutation({
    mutationFn: async (side: DraftSide) => {
      const id = await openDraft()
      return { id, answer: await api.takeSeat(group, id, side, readToss(id)) }
    },
    onSuccess: ({ id, answer }) => {
      writeSeat(id, answer)
      setSeat(answer)
      refresh()
    },
    onError: failed,
  })
  const call = useMutation({
    mutationFn: async (face: CoinFace) => {
      const id = await openDraft()
      return { id, ...(await api.callToss(group, id, face)) }
    },
    onSuccess: ({ id, token, draft: next }) => {
      writeToss(id, token)
      setTossToken(token)
      queryClient.setQueryData(['draft', group], next)
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 409 ? 'The coin was already called.' : 'That did not go through.'
      ),
  })
  const callOff = useMutation({
    mutationFn: () => api.cancelToss(group, draft!.id, tossToken!),
    onSuccess: () => {
      writeToss(draft!.id, null)
      setTossToken(null)
      refresh()
    },
    onError: () => toast.error('Too late: a captain already chose a side.'),
  })
  const leave = useMutation({
    mutationFn: () => api.leaveSeat(group, draft!.id, seat!.side, seat!.token),
    onSettled: () => {
      writeSeat(draft!.id, null)
      setSeat(null)
      refresh()
    },
  })
  const cancel = useMutation({ mutationFn: () => api.cancelDraft(draft!.id), onSuccess: refresh, onError: failed })
  // A misclick, taken back: the captain who locked it, or the admin.
  const undo = useMutation({
    mutationFn: (as: 'captain' | 'admin') =>
      as === 'captain' ? api.undoDraft(group, draft!.id, seat!.token) : api.adminUndoDraft(draft!.id),
    onSuccess: (next) => {
      queryClient.setQueryData(['draft', group], next)
      toast.success('Taken back. The turn is yours again.')
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 409
          ? 'Too late: the draft moved on.'
          : error instanceof ApiError && error.status === 403
            ? 'Only the captain who locked it, or an admin, can take it back.'
            : 'That did not go through.'
      ),
  })
  const free = useMutation({
    mutationFn: (side: DraftSide) => api.freeDraftSeat(draft!.id, side),
    onSuccess: refresh,
    onError: () => toast.error('Could not free that seat. Are you still signed in?'),
  })

  const admin = Boolean(session?.admin)
  const open = Boolean(draft && !draft.finishedAt)
  const roster = rosterOf(roulette)
  const seatBusy = take.isPending || leave.isPending || call.isPending

  // The champion being considered, and the card it would fill, for everyone watching.
  const [selected, setSelected] = useState<number | null>(null)
  useEffect(() => {
    setSelected(null)
  }, [draft?.current?.step])
  const myTurn = Boolean(seat && draft?.current && draft.current.side === seat.side)
  const hovered = myTurn ? selected : (draft?.hover ?? null)
  const preview: Preview =
    draft?.current?.kind === 'pick' && hovered
      ? { side: draft.current.side, championId: hovered, lane: previewLane(draft.actions, draft.current.side) }
      : null

  // The step that was just locked, for the second its card plays the lock-in.
  const sound = useDraftSound()
  const [fresh, setFresh] = useState<number | null>(null)
  const seen = useRef<{ draftId: number; count: number } | null>(null)
  useEffect(() => {
    if (!draft) return
    const locked = justLocked(seen.current, draft)
    seen.current = { draftId: draft.id, count: draft.actions.length }
    if (!locked) return
    setFresh(locked.step)
    sound.cue(locked.kind)
    const timer = setTimeout(() => setFresh(null), 1200)
    return () => clearTimeout(timer)
  }, [draft?.id, draft?.actions.length])

  // Until both captains sit down, the screen is the two seats.
  const waiting = !draft || (open && draft.actions.length === 0 && !(draft.seats.blue && draft.seats.red))
  // A running draft says what it was given; between drafts, what the next one would get.
  const serverNow = useTicker(Boolean(draft?.toss) && waiting) + offset
  const toss = draft && open ? tossScreen(draft.toss, draft, Boolean(tossToken), seat, serverNow) : null
  const noSeats = !draft || draft.finishedAt !== null || (!draft.seats.blue && !draft.seats.red)
  const noNight = !fearlessPending && (open ? draft!.nightId === null : !fearless?.night.active)

  const seatLine = (side: DraftSide) => (
    <SeatLine
      side={side}
      draft={draft}
      seat={seat}
      admin={admin}
      busy={seatBusy}
      onTake={() => take.mutate(side)}
      onLeave={() => leave.mutate()}
      onFree={() => free.mutate(side)}
    />
  )

  return (
    <div className="flex min-h-screen flex-col gap-5 p-4 lg:h-screen lg:px-7 lg:pt-6 lg:pb-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/$group/customs"
          params={{ group }}
          search={{ scope }}
          className="flex items-center gap-2 text-[15px] font-medium text-ink-muted hover:text-ink"
        >
          <ArrowLeftIcon className="size-4" aria-hidden />
          Customs
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={sound.toggle} pressed={sound.on} title={sound.on ? 'Turn the music off' : 'Turn the music on'}>
            {sound.on ? <Volume2Icon className="size-[17px]" aria-hidden /> : <VolumeXIcon className="size-[17px]" aria-hidden />}
            Music
          </Button>
          {open && admin && <Button onClick={() => cancel.mutate()}>Cancel draft</Button>}
          {draft && !open && (
            <Button primary disabled={create.isPending} onClick={() => create.mutate()}>
              New draft
            </Button>
          )}
        </div>
      </header>

      {waiting ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-7 py-8">
          {toss && draft?.toss ? (
            <>
              <Coin
                key={`${draft.toss.landsAt}-${toss.flying}`}
                face={draft.toss.result}
                version={staticData?.version ?? null}
                flightLeftMs={toss.flying ? Date.parse(draft.toss.landsAt) - serverNow : 0}
              />
              <div className="flex flex-col items-center gap-1.5 text-center" aria-live="polite">
                <h1 className="text-[28px] font-bold text-ink">{toss.title}</h1>
                <p className="text-[16px] font-medium text-ink-muted">{toss.line}</p>
                {toss.canCallOff && (
                  <TextButton disabled={callOff.isPending} onClick={() => callOff.mutate()}>
                    Call it off
                  </TextButton>
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-1.5 text-center">
              <h1 className="text-[28px] font-bold text-ink">Draft</h1>
              <p className="text-[16px] font-medium text-ink-muted">Each captain takes a side on their own screen.</p>
            </div>
          )}

          {!toss?.flying && (
            <div className="grid w-full max-w-[658px] gap-[18px] sm:grid-cols-2">
              {(['blue', 'red'] as const).map((side) => (
                <SeatPanel
                  key={side}
                  side={side}
                  draft={draft}
                  seat={seat}
                  busy={seatBusy}
                  locked={toss !== null && !toss.canSit}
                  onTake={() => take.mutate(side)}
                  onLeave={() => leave.mutate()}
                />
              ))}
            </div>
          )}

          {!toss && noSeats && (
            <section className="flex w-full max-w-[658px] flex-wrap items-center justify-between gap-3 rounded-[12px] bg-panel px-6 py-[18px]">
              <div className="flex flex-col gap-[3px]">
                <h2 className="text-[17px] font-bold text-ink">Or flip a coin</h2>
                <p className="text-[15px] font-medium text-ink-muted">Call it, the winner chooses the side.</p>
              </div>
              <div className="flex gap-2.5">
                {(['heads', 'tails'] as const).map((face) => (
                  <button
                    key={face}
                    type="button"
                    disabled={seatBusy}
                    onClick={() => call.mutate(face)}
                    className="tap flex h-[52px] items-center gap-2.5 rounded-[8px] bg-panel-raised pr-[18px] pl-2.5 text-[15px] font-semibold text-ink transition-colors hover:bg-line-strong disabled:opacity-50"
                  >
                    <CoinFaceArt face={face} version={staticData?.version ?? null} size={36} />
                    {face === 'heads' ? 'Heads' : 'Tails'}
                  </button>
                ))}
              </div>
            </section>
          )}

          {noNight && !toss?.flying && <NoNight group={group} scope={scope} admin={admin} running={open} />}
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-[250px_minmax(0,1fr)_250px] lg:gap-6">
          <SideColumn side="blue" draft={draft!} roster={roster.blue} staticData={staticData} preview={preview} fresh={fresh}>
            {seatLine('blue')}
          </SideColumn>
          <Center
            draft={draft!}
            seat={seat}
            myTurn={myTurn}
            admin={admin}
            group={group}
            offset={offset}
            staticData={staticData}
            roster={roster}
            preview={preview}
            selected={selected}
            noNight={noNight}
            undoing={undo.isPending}
            onUndo={(as) => undo.mutate(as)}
            onSelect={(id) => {
              setSelected(id)
              if (seat) api.hoverDraft(group, draft!.id, seat.token, id).catch(() => {})
            }}
            onLocked={(next) => {
              setSelected(null)
              queryClient.setQueryData(['draft', group], next)
            }}
          />
          <SideColumn side="red" draft={draft!} roster={roster.red} staticData={staticData} preview={preview} fresh={fresh}>
            {seatLine('red')}
          </SideColumn>
        </div>
      )}
    </div>
  )
}

/** Who plays which lane on each side, from the role roulette's latest draw. */
function rosterOf(roulette: Awaited<ReturnType<typeof api.roulette>> | undefined): Roster {
  const roster: Roster = { blue: {}, red: {} }
  if (!roulette?.lobby || !roulette.draw) return roster
  for (const side of ['blue', 'red'] as const) {
    ROLES.forEach((role, laneIndex) => {
      const index = roulette.draw!.roles[side][laneIndex]
      const player = index === null || index === undefined ? undefined : roulette.lobby!.teams[side][index]
      if (player) roster[side][role.key] = player.name.split('#')[0]
    })
  }
  return roster
}

/** One side before the draft starts: who sits there, and the button to sit down. */
function SeatPanel({
  side,
  draft,
  seat,
  busy,
  locked = false,
  onTake,
  onLeave,
}: {
  side: DraftSide
  draft: DraftView | null
  seat: Seat | null
  busy: boolean
  /** The coin says someone else chooses first. */
  locked?: boolean
  onTake: () => void
  onLeave: () => void
}) {
  const mine = seat?.side === side
  const taken = Boolean(draft && !draft.finishedAt && draft.seats[side])
  return (
    <section className="flex flex-col gap-[18px] rounded-[12px] bg-panel p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] font-bold text-ink">{SIDE_NAME[side]} side</h2>
        <p className="text-[15px] font-medium text-ink-muted">
          {mine ? 'You are captain' : taken ? 'Captain seated' : 'No captain yet'}
        </p>
      </div>
      {mine ? (
        <Button wide disabled={busy} onClick={onLeave}>
          Leave this side
        </Button>
      ) : taken ? (
        <div className="flex h-11 items-center justify-center gap-2.5 rounded-[8px] bg-ground text-[15px] font-semibold text-ink-muted">
          <CheckIcon className="size-[17px]" aria-hidden />
          Side taken
        </div>
      ) : (
        <Button wide primary disabled={busy || locked || Boolean(seat)} onClick={onTake}>
          Take this side
        </Button>
      )}
    </section>
  )
}

/** Under a side's name during the draft: who holds the seat, and what you can do about it. */
function SeatLine({
  side,
  draft,
  seat,
  admin,
  busy,
  onTake,
  onLeave,
  onFree,
}: {
  side: DraftSide
  draft: DraftView | null
  seat: Seat | null
  admin: boolean
  busy: boolean
  onTake: () => void
  onLeave: () => void
  onFree: () => void
}) {
  if (!draft || draft.finishedAt) return <span className="text-ink-muted">Draft complete</span>
  if (seat?.side === side) {
    return (
      <>
        <span className="text-ink-muted">You are captain</span>
        <TextButton disabled={busy} onClick={onLeave}>
          Leave
        </TextButton>
      </>
    )
  }
  if (draft.seats[side]) {
    return (
      <>
        <span className="text-ink-muted">Captain seated</span>
        {admin && <TextButton onClick={onFree}>Free the seat</TextButton>}
      </>
    )
  }
  return (
    <>
      <span className="text-ink-muted">No captain yet</span>
      {!seat && (
        <TextButton disabled={busy} onClick={onTake}>
          Take this side
        </TextButton>
      )}
    </>
  )
}

/**
 * Drafting with no fearless night running burns nothing: the champions of the
 * evening's earlier games stay pickable. Said out loud, so nobody finds out two
 * games in.
 */
function NoNight({
  group,
  scope,
  admin,
  running,
}: {
  group: string
  scope: QueueScope
  admin: boolean
  running: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 text-center text-[15px]">
      <p className="font-medium text-ink-muted">
        No fearless night is running, so {running ? 'nothing is burned in this draft.' : 'every champion is open.'}
      </p>
      {admin ? (
        <Link
          to="/$group/fearless"
          params={{ group }}
          search={{ scope }}
          className="flex h-10 items-center gap-2 font-semibold text-link hover:text-ink"
        >
          Start a fearless night
          <ChevronRightIcon className="size-[17px]" aria-hidden />
        </Link>
      ) : (
        <span className="font-medium text-ink-muted">Ask an admin to start one.</span>
      )}
    </div>
  )
}

/** A side: its name and seat, its five picks, its bans. Red mirrors Blue. */
function SideColumn({
  side,
  draft,
  roster,
  staticData,
  preview,
  fresh,
  children,
}: {
  side: DraftSide
  draft: DraftView
  roster: Partial<Record<DraftRole, string>>
  staticData: StaticData | undefined
  preview: Preview
  fresh: number | null
  children: ReactNode
}) {
  const picks = picksByRole(draft.actions, side)
  const picking = draft.current?.side === side && draft.current.kind === 'pick'
  const red = side === 'red'
  const bans = bansOf(draft.actions, side)
  const banTurn = draft.current?.kind === 'ban' && draft.current.side === side
  const nextBan = banTurn ? bans.indexOf(null) : -1

  return (
    <section className={`flex min-h-0 flex-col gap-2 ${red ? 'items-end text-right' : ''}`}>
      <div className={`flex min-h-[62px] w-full flex-col gap-[3px] ${red ? 'items-end' : ''}`}>
        <h2 className="text-[22px] font-bold text-ink">{SIDE_NAME[side]} side</h2>
        <div className="flex flex-wrap items-center gap-x-2.5 text-[15px] font-medium">{children}</div>
      </div>

      <ul className="flex w-full flex-col gap-2" aria-label={`${SIDE_NAME[side]} picks`}>
        {ROLES.map((role) => {
          const locked = picks[role.key]
          const ghost = !locked && preview?.side === side && preview.lane === role.key ? preview.championId : null
          const championId = locked ?? ghost
          const champion = championId ? staticData?.champions[String(championId)] : undefined
          const icon = champion ? championIcon(staticData?.version ?? null, champion.slug) : null
          // Only the card the hovered champion would fill: every free lane saying it would be noise.
          const next = !locked && picking && preview?.side === side && preview.lane === role.key
          const justPicked =
            fresh !== null &&
            draft.actions.some((a) => a.step === fresh && a.side === side && a.kind === 'pick' && a.role === role.key)
          const player = roster[role.key]
          return (
            <li
              key={role.key}
              className={`relative flex h-[72px] items-center gap-3.5 overflow-hidden rounded-[12px] border bg-panel p-3 lg:h-[84px] ${
                next ? 'border-accent' : 'border-transparent'
              } ${red ? 'flex-row-reverse' : ''} ${justPicked ? 'draft-pick-fresh' : ''}`}
              style={{ ['--draft-side' as string]: 'var(--color-accent)' }}
            >
              {icon ? (
                <img
                  src={icon}
                  alt=""
                  className={`draft-pick-art size-12 shrink-0 rounded-[10px] lg:size-[60px] ${ghost ? 'opacity-50' : ''}`}
                />
              ) : (
                <span className="flex size-12 shrink-0 items-center justify-center rounded-[10px] bg-panel-raised lg:size-[60px]">
                  <img src={roleIcon(role.icon)} alt="" width={26} height={26} />
                </span>
              )}
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span
                  className={`truncate text-[17px] font-bold ${champion && !ghost ? 'text-ink' : 'text-ink-muted'}`}
                >
                  {champion?.name ?? role.label}
                </span>
                <span className="truncate text-[14px] font-medium text-ink-muted">
                  {player ?? (champion ? role.label : '')}
                </span>
              </span>
            </li>
          )
        })}
      </ul>

      <div className={`flex w-full flex-col gap-2 pt-3 ${red ? 'items-end' : ''}`}>
        <span className="text-[15px] font-semibold text-ink-muted">Bans</span>
        <ol aria-label={`${SIDE_NAME[side]} bans`} className="flex flex-wrap gap-2">
          {bans.map((championId, index) => {
            const justBanned =
              fresh !== null &&
              championId !== null &&
              draft.actions.some((a) => a.step === fresh && a.kind === 'ban' && a.championId === championId)
            const champion = championId ? staticData?.champions[String(championId)] : undefined
            const src = champion ? championIcon(staticData?.version ?? null, champion.slug) : null
            return (
              <li
                key={index}
                title={champion?.name}
                className={`relative size-[43px] overflow-hidden rounded-[10px] border bg-panel ${
                  index === nextBan ? 'border-accent' : 'border-transparent'
                } ${justBanned ? 'draft-ban-fresh' : ''}`}
              >
                {src && <img src={src} alt={champion?.name ?? ''} className="draft-ban-icon size-full" />}
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

function Center({
  draft,
  seat,
  myTurn,
  admin,
  group,
  offset,
  staticData,
  roster,
  preview,
  selected,
  noNight,
  undoing,
  onUndo,
  onSelect,
  onLocked,
}: {
  draft: DraftView
  seat: Seat | null
  myTurn: boolean
  admin: boolean
  group: string
  offset: number
  staticData: StaticData | undefined
  roster: Roster
  preview: Preview
  selected: number | null
  noNight: boolean
  undoing: boolean
  onUndo: (as: 'captain' | 'admin') => void
  onSelect: (id: number) => void
  onLocked: (next: DraftView) => void
}) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL')

  const champions: ChampionEntry[] = useMemo(
    () =>
      Object.entries(staticData?.champions ?? {}).map(([id, c]) => ({
        id: Number(id),
        name: c.name,
        slug: c.slug,
        positions: c.positions ?? [],
      })),
    [staticData]
  )
  const used = new Set(draft.actions.map((action) => action.championId))
  const burned = new Set(draft.burned)
  const shown = searchChampions(champions, query).filter((c) => matchesRole(c.positions, roleFilter))
  const chosen = champions.find((c) => c.id === selected)
  const current = draft.current

  const lock = useMutation({
    mutationFn: () => api.lockDraft(group, draft.id, seat!.token, selected!),
    onSuccess: onLocked,
    onError: (error) => toast.error(lockError(error instanceof ApiError ? error.status : 422)),
  })

  const player = current && preview?.lane ? roster[current.side][preview.lane] : undefined
  const choice = !chosen
    ? `Choose a champion to ${current?.kind ?? 'pick'}`
    : current?.kind === 'ban'
      ? `Ban ${chosen.name}`
      : player
        ? `${chosen.name} for ${player}`
        : chosen.name

  return (
    <section className="order-first col-span-2 flex min-h-0 flex-col gap-4 lg:order-none lg:col-span-1">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-[3px]">
          <h1 className="text-[22px] font-bold text-ink">
            {myTurn && current ? `Your turn to ${current.kind}` : turnLabel(current)}
          </h1>
          <TakeBack draft={draft} seat={seat} admin={admin} staticData={staticData} busy={undoing} onUndo={onUndo} />
        </div>
        <Clock draft={draft} offset={offset} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex h-10 w-[230px] max-w-full items-center gap-2.5 rounded-[8px] bg-panel px-3.5">
            <SearchIcon className="size-[17px] shrink-0 text-ink-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search champions"
              aria-label="Search champions"
              className="min-w-0 flex-1 bg-transparent text-[15px] font-medium text-ink outline-none placeholder:text-ink-muted"
            />
          </label>
          <RoleFilterBar value={roleFilter} onChange={setRoleFilter} />
        </div>
        <span className="text-[15px] font-medium text-ink-muted">
          {noNight ? 'Nothing burned' : `${draft.burned.length} burned tonight`}
        </span>
      </div>

      <ul className="flex max-h-[50vh] min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto p-0.5 lg:max-h-none">
        {shown.map((champion) => {
          const out = used.has(champion.id) || burned.has(champion.id)
          const src = championIcon(staticData?.version ?? null, champion.slug)
          const highlighted = champion.id === selected || champion.id === draft.hover
          return (
            <li key={champion.id}>
              <button
                type="button"
                disabled={!myTurn || out}
                onClick={() => onSelect(champion.id)}
                aria-pressed={highlighted}
                title={champion.name}
                aria-label={`${champion.name}${burned.has(champion.id) ? ', burned' : used.has(champion.id) ? ', taken' : ''}`}
                className={`group/c block size-12 overflow-hidden rounded-[10px] bg-panel-raised ring-2 ring-offset-2 ring-offset-ground transition ${
                  highlighted ? 'ring-accent' : 'ring-transparent'
                } ${myTurn && !out ? 'cursor-pointer hover:ring-line-strong' : 'cursor-default'}`}
              >
                {src && (
                  <img
                    src={src}
                    alt=""
                    loading="lazy"
                    className={`size-full transition-transform ${out ? 'opacity-[0.22]' : myTurn ? 'group-hover/c:scale-105' : ''}`}
                  />
                )}
              </button>
            </li>
          )
        })}
      </ul>

      {myTurn && (
        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-panel px-3.5 py-3">
          <span className="min-w-0 truncate text-[17px] font-semibold text-ink">{choice}</span>
          <Button primary tall disabled={!selected || lock.isPending} onClick={() => lock.mutate()}>
            Lock in
          </Button>
        </div>
      )}
    </section>
  )
}

/** Seconds left in the step, large, turning red at the end. */
function Clock({ draft, offset }: { draft: DraftView; offset: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!draft.current) return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [draft.current?.step])
  if (!draft.current) return null
  const left = secondsLeft(draft.stepStartedAt, offset, now)
  return (
    <span className={`tnum text-[44px] leading-none font-bold ${left <= 5 ? 'text-loss' : 'text-ink'}`}>{left}</span>
  )
}

/**
 * Locked the wrong champion? The captain who did can take it back until the
 * other side plays; the admin can take back any last move, even the one that
 * finished the draft.
 */
function TakeBack({
  draft,
  seat,
  admin,
  staticData,
  busy,
  onUndo,
}: {
  draft: DraftView
  seat: Seat | null
  admin: boolean
  staticData: StaticData | undefined
  busy: boolean
  onUndo: (as: 'captain' | 'admin') => void
}) {
  const last = draft.actions.at(-1)
  if (!last) return null
  const mine = seat?.side === last.side
  const name = staticData?.champions[String(last.championId)]?.name ?? 'a champion'
  return (
    <p className="flex flex-wrap items-center gap-x-2.5 text-[15px]">
      <span className="font-medium text-ink-muted">
        {mine ? 'You' : SIDE_NAME[last.side]} {last.kind === 'ban' ? 'banned' : 'picked'} {name}
      </span>
      {(mine || admin) && (
        <TextButton disabled={busy} onClick={() => onUndo(mine ? 'captain' : 'admin')}>
          Take it back
        </TextButton>
      )}
    </p>
  )
}

function Button({
  children,
  onClick,
  disabled,
  primary,
  wide,
  tall,
  pressed,
  title,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  primary?: boolean
  wide?: boolean
  tall?: boolean
  pressed?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={pressed}
      title={title}
      className={`tap flex items-center justify-center gap-2.5 rounded-[8px] px-4 text-[15px] transition-colors disabled:opacity-50 ${
        tall || wide ? 'h-11' : 'h-10'
      } ${wide ? 'w-full' : ''} ${tall ? 'min-w-[130px]' : ''} ${
        primary
          ? 'bg-accent font-bold text-on-accent hover:opacity-90'
          : wide
            ? 'bg-panel-raised font-semibold text-ink hover:bg-line-strong'
            : 'bg-panel font-semibold text-ink hover:bg-panel-raised'
      }`}
    >
      {children}
    </button>
  )
}

function TextButton({ children, onClick, disabled }: { children: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="tap font-semibold text-link hover:text-ink disabled:opacity-50"
    >
      {children}
    </button>
  )
}

/** Re-renders a few times a second while on, for a countdown to a server time. */
function useTicker(on: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const timer = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(timer)
  }, [on])
  return on ? now : Date.now()
}

/** Heads is Twisted Fate, tails is Ahri: a gold coin with a champion on each side. */
const COIN_CHAMPION: Record<CoinFace, string> = { heads: 'TwistedFate', tails: 'Ahri' }

function CoinFaceArt({ face, version, size }: { face: CoinFace; version: string | null; size: number }) {
  const src = championIcon(version, COIN_CHAMPION[face])
  const rim = Math.max(2, Math.round(size * 0.057))
  return (
    <span
      aria-hidden
      className="relative block shrink-0 rounded-full bg-[#C8AA6E]"
      style={{ width: size, height: size, padding: rim }}
    >
      <span className="block size-full rounded-full bg-[#6B5428]" style={{ padding: Math.max(1, rim / 2) }}>
        <span className="block size-full overflow-hidden rounded-full">
          {src && <img src={src} alt="" className="size-full scale-[1.16] object-cover" />}
        </span>
      </span>
    </span>
  )
}

/**
 * The tossed coin. In the air it spins and lands on the face the server drew;
 * a screen that opens mid-flight joins the spin where the others are.
 */
function Coin({ face, version, flightLeftMs }: { face: CoinFace; version: string | null; flightLeftMs: number }) {
  // Fixed at mount: the spin then runs on its own clock.
  const [delay] = useState(() => (flightLeftMs > 0 ? -(TOSS_FLIGHT_MS - flightLeftMs) : 0))
  const flying = flightLeftMs > 0
  return (
    <div className="coin-stage" role="img" aria-label={flying ? 'The coin is in the air' : `The coin landed on ${face}`}>
      <div
        className={`coin ${flying ? 'coin-flying' : ''}`}
        data-face={face}
        style={flying ? { animationDelay: `${delay}ms` } : undefined}
      >
        <div className="coin-face">
          <CoinFaceArt face="heads" version={version} size={176} />
        </div>
        <div className="coin-face coin-back">
          <CoinFaceArt face="tails" version={version} size={176} />
        </div>
      </div>
    </div>
  )
}

/** As long as the server keeps the coin in the air (TOSS_FLIGHT_MS in the API). */
const TOSS_FLIGHT_MS = 2400
