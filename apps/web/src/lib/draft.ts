import { DRAFT_ROLES, nextSeat, type DraftAction, type DraftRole, type DraftSide } from '@pasen/shared'

/** The length of a turn on the clock. Shown only: nothing happens at zero. */
export const TURN_SECONDS = 30

/** Seconds left in the turn, on the server's clock, never below zero. */
export function secondsLeft(stepStartedAt: string, serverOffsetMs: number, now: number = Date.now()): number {
  const elapsed = now + serverOffsetMs - Date.parse(stepStartedAt)
  return Math.max(0, Math.min(TURN_SECONDS, Math.ceil(TURN_SECONDS - elapsed / 1000)))
}

/** A side's picks, lane by lane, so each sits in front of the player of that lane. */
export function picksByRole(actions: readonly DraftAction[], side: DraftSide): Record<DraftRole, number | null> {
  const lanes = Object.fromEntries(DRAFT_ROLES.map((role) => [role, null])) as Record<DraftRole, number | null>
  for (const action of actions) {
    if (action.side === side && action.kind === 'pick' && action.role) lanes[action.role] = action.championId
  }
  return lanes
}

/** A side's five bans, in the order they were made, empty slots last. */
export function bansOf(actions: readonly DraftAction[], side: DraftSide): (number | null)[] {
  const bans = actions.filter((a) => a.side === side && a.kind === 'ban').map((a) => a.championId)
  return [...bans, ...Array(5 - bans.length).fill(null)]
}

export function turnLabel(current: { step?: number; side: DraftSide; kind: 'ban' | 'pick' } | null): string {
  if (!current) return 'Draft complete'
  return `${current.side === 'blue' ? 'Blue' : 'Red'} ${current.kind === 'ban' ? 'banning' : 'picking'}`
}

const SEAT_KEY = (draftId: number) => `pasen-draft-seat-${draftId}`

/** The seat this browser holds in a draft, if any. Kept in the browser only: it is the captain's key. */
export function readSeat(draftId: number): { side: DraftSide; token: string } | null {
  try {
    const raw = localStorage.getItem(SEAT_KEY(draftId))
    return raw ? (JSON.parse(raw) as { side: DraftSide; token: string }) : null
  } catch {
    return null
  }
}

export function writeSeat(draftId: number, seat: { side: DraftSide; token: string } | null) {
  try {
    if (seat) localStorage.setItem(SEAT_KEY(draftId), JSON.stringify(seat))
    else localStorage.removeItem(SEAT_KEY(draftId))
  } catch {
    // Private mode: the seat lasts as long as the page does.
  }
}

const TOSS_KEY = (draftId: number) => `pasen-draft-toss-${draftId}`

/** The token of the coin toss this browser called in a draft, if it did. */
export function readToss(draftId: number): string | null {
  try {
    return localStorage.getItem(TOSS_KEY(draftId))
  } catch {
    return null
  }
}

export function writeToss(draftId: number, token: string | null) {
  try {
    if (token) localStorage.setItem(TOSS_KEY(draftId), token)
    else localStorage.removeItem(TOSS_KEY(draftId))
  } catch {
    // Private mode: the call lasts as long as the page does.
  }
}

type Toss = { call: 'heads' | 'tails'; result: 'heads' | 'tails'; landsAt: string }

export type TossScreen = {
  /** The coin is still spinning on every screen. */
  flying: boolean
  title: string
  line: string
  /** Whether this screen may take a side now. */
  canSit: boolean
  /** The caller, having lost, may call it off if the other captain never shows. */
  canCallOff: boolean
}

const face = (f: 'heads' | 'tails') => (f === 'heads' ? 'Heads' : 'Tails')

/**
 * What a screen says about the coin toss, from where it stands: the caller
 * or not, before the coin lands, once it has, once the winner sat down.
 * Null when no coin was called, or both captains sit (the draft is on).
 */
export function tossScreen(
  toss: Toss | null,
  draft: { seats: Record<DraftSide, boolean> },
  called: boolean,
  seat: { side: DraftSide } | null,
  serverNow: number
): TossScreen | null {
  if (!toss || (draft.seats.blue && draft.seats.red)) return null
  if (serverNow < Date.parse(toss.landsAt)) {
    return {
      flying: true,
      title: called ? `You called ${toss.call}` : `${face(toss.call)} was called`,
      line: 'Everyone sees the same flip.',
      canSit: false,
      canCallOff: false,
    }
  }
  const taken = draft.seats.blue ? 'blue' : draft.seats.red ? 'red' : null
  if (taken) {
    const sideName = taken === 'blue' ? 'Blue' : 'Red'
    return {
      flying: false,
      title: face(toss.result),
      line:
        seat?.side === taken
          ? `You took ${sideName} side. The other captain takes the one left.`
          : `The captain who had ${toss.result} took ${sideName} side.`,
      canSit: !seat,
      canCallOff: false,
    }
  }
  const callerWon = toss.call === toss.result
  if (called) {
    return callerWon
      ? { flying: false, title: `${face(toss.result)}, you won the toss`, line: 'Choose your side.', canSit: true, canCallOff: false }
      : {
          flying: false,
          title: `${face(toss.result)}, you lost the toss`,
          line: 'The other captain chooses first.',
          canSit: false,
          canCallOff: true,
        }
  }
  return callerWon
    ? {
        flying: false,
        title: face(toss.result),
        line: `The captain who called ${toss.call} chooses first.`,
        canSit: false,
        canCallOff: false,
      }
    : {
        flying: false,
        title: `${face(toss.result)}, ${toss.call} was called`,
        line: 'The other captain chooses first: if that is you, choose your side.',
        canSit: true,
        canCallOff: false,
      }
}

/**
 * Whether the seat this browser remembers is still taken at all. When the
 * admin frees it, the page must stop acting as that side's captain.
 */
export function seatStillHeld(seat: { side: DraftSide } | null, draft: { seats: Record<DraftSide, boolean> }): boolean {
  return Boolean(seat && draft.seats[seat.side])
}

/** What to tell a captain whose lock the server refused. */
export function lockError(status: number): string {
  if (status === 409) return 'Someone was quicker. The draft has moved on.'
  if (status === 401) return 'Your seat was freed. Take it again to keep playing.'
  if (status === 403) return 'It is not your turn.'
  return 'That champion is banned, picked or burned.'
}

/**
 * The seat a hovered champion would fill if locked now - the side's next
 * empty one, as the server decides - so every screen previews it in the same
 * card.
 */
export function previewLane(actions: readonly DraftAction[], side: DraftSide): DraftRole | null {
  const taken = actions.filter((a) => a.side === side && a.kind === 'pick' && a.role).map((a) => a.role as string)
  return nextSeat(taken)
}

/**
 * The action a fresh poll brought in, if any, so its card can play the
 * lock-in. Nothing on the first look at a draft, or at a new one: those were
 * locked before this page saw them, and opening the page is not a lock-in.
 */
export function justLocked(
  seen: { draftId: number; count: number } | null,
  draft: { id: number; actions: readonly DraftAction[] }
): DraftAction | null {
  if (!seen || seen.draftId !== draft.id || draft.actions.length <= seen.count) return null
  return draft.actions.at(-1) ?? null
}
