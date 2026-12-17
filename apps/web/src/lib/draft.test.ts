import { describe, expect, it } from 'vitest'
import type { DraftAction } from '@pasen/shared'

import { bansOf, justLocked, lockError, picksByRole, previewLane, seatStillHeld, secondsLeft, tossScreen, turnLabel } from '@/lib/draft'

const actions: DraftAction[] = [
  { step: 0, side: 'blue', kind: 'ban', championId: 10, role: null },
  { step: 1, side: 'red', kind: 'ban', championId: 11, role: null },
  { step: 6, side: 'blue', kind: 'pick', championId: 20, role: 'MIDDLE' },
  { step: 7, side: 'red', kind: 'pick', championId: 21, role: 'TOP' },
]

describe('secondsLeft', () => {
  const started = '2026-10-25T20:00:00.000Z'
  const at = (s: number) => Date.parse(started) + s * 1000

  it('counts thirty seconds down from the start of the turn, on the server clock', () => {
    expect(secondsLeft(started, 0, at(0))).toBe(30)
    expect(secondsLeft(started, 0, at(12.2))).toBe(18)
    expect(secondsLeft(started, 2000, at(12.2))).toBe(16)
  })

  it('stops at zero: the timer only shows', () => {
    expect(secondsLeft(started, 0, at(95))).toBe(0)
  })
})

describe('picksByRole', () => {
  it("lays a side's picks out lane by lane", () => {
    expect(picksByRole(actions, 'blue')).toEqual({ TOP: null, JUNGLE: null, MIDDLE: 20, BOTTOM: null, UTILITY: null })
    expect(picksByRole(actions, 'red').TOP).toBe(21)
  })
})

describe('bansOf', () => {
  it("lists a side's bans in order, padded to five", () => {
    expect(bansOf(actions, 'blue')).toEqual([10, null, null, null, null])
  })
})

describe('turnLabel', () => {
  it('says who is doing what', () => {
    expect(turnLabel({ step: 6, side: 'blue', kind: 'pick' })).toBe('Blue picking')
    expect(turnLabel({ step: 1, side: 'red', kind: 'ban' })).toBe('Red banning')
    expect(turnLabel(null)).toBe('Draft complete')
  })
})

describe('seatStillHeld', () => {
  it("forgets a seat the admin freed, or that nobody holds any more", () => {
    expect(seatStillHeld({ side: 'blue' }, { seats: { blue: true, red: false } })).toBe(true)
    expect(seatStillHeld({ side: 'blue' }, { seats: { blue: false, red: false } })).toBe(false)
    expect(seatStillHeld(null, { seats: { blue: true, red: true } })).toBe(false)
  })
})

describe('lockError', () => {
  it('says why a lock was refused', () => {
    expect(lockError(409)).toBe('Someone was quicker. The draft has moved on.')
    expect(lockError(401)).toBe('Your seat was freed. Take it again to keep playing.')
    expect(lockError(422)).toBe('That champion is banned, picked or burned.')
    expect(lockError(403)).toBe('It is not your turn.')
  })
})

describe('previewLane', () => {
  it('shows the hovered champion in the side’s next empty seat, whatever it plays', () => {
    // Blue holds MIDDLE from an older draft: the first empty seat is still TOP.
    expect(previewLane(actions, 'blue')).toBe('TOP')
    expect(previewLane(actions, 'red')).toBe('JUNGLE')
  })
})

describe('justLocked', () => {
  const draft = { id: 4, actions }

  it('is the newest action once a poll brings it in', () => {
    expect(justLocked({ draftId: 4, count: 3 }, draft)).toEqual(actions[3])
  })

  it('is nothing on the first look, on a new draft, or when nothing moved', () => {
    expect(justLocked(null, draft)).toBeNull()
    expect(justLocked({ draftId: 3, count: 0 }, draft)).toBeNull()
    expect(justLocked({ draftId: 4, count: 4 }, draft)).toBeNull()
  })
})

describe('tossScreen', () => {
  const landsAt = '2026-10-25T20:00:02.400Z'
  const before = Date.parse(landsAt) - 1000
  const after = Date.parse(landsAt) + 1000
  const empty = { seats: { blue: false, red: false } }
  const won = { call: 'heads' as const, result: 'heads' as const, landsAt }
  const lost = { call: 'heads' as const, result: 'tails' as const, landsAt }

  it('shows the same flip on every screen while the coin is in the air', () => {
    expect(tossScreen(won, empty, true, null, before)).toMatchObject({ flying: true, title: 'You called heads', canSit: false })
    expect(tossScreen(won, empty, false, null, before)).toMatchObject({ flying: true, title: 'Heads was called' })
  })

  it('lets only the winner sit down first', () => {
    expect(tossScreen(won, empty, true, null, after)).toMatchObject({ title: 'Heads, you won the toss', canSit: true })
    expect(tossScreen(won, empty, false, null, after)).toMatchObject({ canSit: false })
    expect(tossScreen(lost, empty, true, null, after)).toMatchObject({
      title: 'Tails, you lost the toss',
      canSit: false,
      canCallOff: true,
    })
    expect(tossScreen(lost, empty, false, null, after)).toMatchObject({ canSit: true })
  })

  it('names the side the winner took, then leaves the other one open', () => {
    const blueTaken = { seats: { blue: true, red: false } }
    expect(tossScreen(won, blueTaken, false, null, after)).toMatchObject({
      title: 'Heads',
      line: 'The captain who had heads took Blue side.',
      canSit: true,
    })
    expect(tossScreen(won, blueTaken, true, { side: 'blue' }, after)).toMatchObject({ canSit: false })
  })

  it('steps aside once both captains sit, or when nobody called', () => {
    expect(tossScreen(won, { seats: { blue: true, red: true } }, true, null, after)).toBeNull()
    expect(tossScreen(null, empty, false, null, after)).toBeNull()
  })
})
