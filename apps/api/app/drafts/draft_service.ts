import { createHash, randomBytes } from 'node:crypto'
import db from '@adonisjs/lucid/services/db'
import { DRAFT_STEPS, currentStep, validateAction, type DraftAction, type DraftRole, type DraftSide } from '@pasen/shared'
import { DateTime } from 'luxon'

import Draft from '#models/draft'
import DraftActionRow from '#models/draft_action'
import FearlessNight from '#models/fearless_night'
import Group from '#models/group'
import StaticChampion from '#models/static_champion'
import { FearlessService } from '#fearless/fearless_service'

const randomFace = (): CoinFace => (randomBytes(1)[0] < 128 ? 'heads' : 'tails')

export class DraftError extends Error {
  constructor(
    readonly status: 401 | 403 | 404 | 409 | 422,
    message: string
  ) {
    super(message)
  }
}

/** How long the coin spins on every screen before it lands. */
export const TOSS_FLIGHT_MS = 2400

export type CoinFace = 'heads' | 'tails'

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** Postgres refusing a write another request just made: a unique or foreign key clash. */
const lostRace = (error: unknown) => ['23505', '23503'].includes((error as { code?: string })?.code ?? '')

/**
 * The burned list changes when a game is uploaded, not every second; every
 * viewer polls the draft each second, so it is worked out once per night for
 * a few seconds rather than once per request.
 */
const BURNED_TTL_MS = 10_000
const burnedCache = new Map<number, { at: number; ids: number[] }>()

export type DraftView = {
  id: number
  nightId: number | null
  serverTime: string
  createdAt: string
  stepStartedAt: string
  finishedAt: string | null
  seats: Record<DraftSide, boolean>
  hover: number | null
  current: { step: number; side: DraftSide; kind: 'ban' | 'pick' } | null
  actions: DraftAction[]
  /** Champions burned in the fearless night this draft belongs to, while it runs. */
  burned: number[]
  /** The coin toss, if one was called. The winner of it sits down first. */
  toss: { call: CoinFace; result: CoinFace; landsAt: string } | null
}

/**
 * Running a draft: seats, turns, bans and picks. The rules themselves live in
 * @pasen/shared so the page shows exactly what this enforces.
 */
export class DraftService {
  /** The running draft if there is one, otherwise the last one played. */
  async current(group: Group): Promise<Draft | null> {
    return Draft.query()
      .where('group_id', group.id)
      .orderByRaw('(finished_at IS NULL) DESC')
      .orderBy('id', 'desc')
      .first()
  }

  async create(group: Group): Promise<Draft> {
    const open = await Draft.query().where('group_id', group.id).whereNull('finished_at').first()
    if (open) throw new DraftError(409, 'A draft is already running. Finish it, or ask the admin to cancel it.')

    const fearless = new FearlessService()
    const night = await fearless.latest(group)
    const active = night ? (await fearless.board(night)).night.active : false
    try {
      // Its own transaction, so a clash rolls back alone instead of poisoning the connection.
      return await db.transaction((trx) =>
        Draft.create(
          { groupId: group.id, fearlessNightId: active ? night!.id : null, stepStartedAt: DateTime.now() },
          { client: trx }
        )
      )
    } catch (error) {
      // Someone else pressed New draft a moment earlier: theirs stands.
      if (lostRace(error)) throw new DraftError(409, 'A draft is already running.')
      throw error
    }
  }

  /**
   * A captain calls the coin before anyone sits down. The flip is decided here,
   * at once; every screen shows it spinning until it lands. Returns the
   * caller's token, which says whether they won.
   */
  async toss(draft: Draft, call: CoinFace, flip: () => CoinFace = randomFace): Promise<string> {
    if (draft.finishedAt) throw new DraftError(409, 'This draft is over.')
    const token = randomBytes(24).toString('base64url')
    const updated = await db
      .from('drafts')
      .where('id', draft.id)
      .whereNull('toss_call')
      .whereNull('blue_seat')
      .whereNull('red_seat')
      .update({
        toss_call: call,
        toss_result: flip(),
        toss_caller: hash(token),
        toss_lands_at: DateTime.now().plus({ milliseconds: TOSS_FLIGHT_MS }).toJSDate(),
      })
    if (Number(Array.isArray(updated) ? updated[0] : updated) === 0) {
      throw new DraftError(409, 'The coin was already called, or a captain already sat down.')
    }
    await draft.refresh()
    return token
  }

  /** The caller calls the toss off, while nobody has sat down: the other captain never came. */
  async cancelToss(draft: Draft, token: string | undefined) {
    if (!draft.tossCaller || !token || hash(token) !== draft.tossCaller) {
      throw new DraftError(403, 'Only the captain who called the coin can call it off.')
    }
    if (draft.blueSeat || draft.redSeat) throw new DraftError(409, 'A captain already chose a side.')
    draft.merge({ tossCall: null, tossResult: null, tossCaller: null, tossLandsAt: null })
    await draft.save()
  }

  /**
   * After a toss, the first seat is the winner's: the caller if the coin
   * landed on their call, anyone else if not. The second seat is free.
   */
  #tossAllows(draft: Draft, tossToken: string | undefined) {
    if (!draft.tossCall || draft.blueSeat || draft.redSeat) return
    if (draft.tossLandsAt && draft.tossLandsAt > DateTime.now()) {
      throw new DraftError(409, 'The coin is still in the air.')
    }
    const caller = Boolean(tossToken) && hash(tossToken!) === draft.tossCaller
    const callerWon = draft.tossCall === draft.tossResult
    if (caller !== callerWon) throw new DraftError(403, 'The winner of the toss chooses a side first.')
  }

  async takeSeat(draft: Draft, side: DraftSide, tossToken?: string): Promise<string> {
    this.#tossAllows(draft, tossToken)
    const column = side === 'blue' ? 'blue_seat' : 'red_seat'
    const token = randomBytes(24).toString('base64url')
    // Conditional update: two people clicking the same seat at once, one gets it.
    const updated = await db.from('drafts').where('id', draft.id).whereNull(column).update({ [column]: hash(token) })
    if (Number(Array.isArray(updated) ? updated[0] : updated) === 0) {
      throw new DraftError(409, 'Someone already has that seat.')
    }
    return token
  }

  async leaveSeat(draft: Draft, side: DraftSide, token: string | undefined) {
    if (this.#sideOf(draft, token) !== side) throw new DraftError(403, 'That seat is not yours.')
    await this.freeSeat(draft, side)
  }

  async freeSeat(draft: Draft, side: DraftSide) {
    if (side === 'blue') draft.blueSeat = null
    else draft.redSeat = null
    await draft.save()
  }

  async hover(draft: Draft, token: string | undefined, championId: number | null) {
    await draft.load('actions')
    // Only the captain on the clock shows what they are looking at.
    this.#playing(draft, token)
    draft.hoverChampionId = championId
    await draft.save()
  }

  async act(draft: Draft, token: string | undefined, championId: number) {
    await draft.load('actions')
    const side = this.#playing(draft, token)
    if (!(await StaticChampion.find(championId))) throw new DraftError(422, 'No champion with that id.')

    const verdict = validateAction({
      actions: this.#actions(draft),
      burned: new Set(await this.#burned(draft)),
      side,
      championId,
    })
    if (!verdict.ok) {
      throw new DraftError(verdict.reason === 'not-your-turn' ? 403 : verdict.reason === 'finished' ? 409 : 422, verdict.reason)
    }

    try {
      await this.#record(draft, side, championId, verdict)
    } catch (error) {
      // A double click, or the other tab: the same step was just written.
      if (lostRace(error)) throw new DraftError(409, 'Someone was quicker.')
      throw error
    }
  }

  /**
   * Takes back the last pick or ban: a misclick, caught in time. The captain
   * who locked it can, the admin can (`by: 'admin'`), and only while it is
   * still the last move - a lock that landed meanwhile wins, and nothing is
   * undone under it.
   */
  async undoLast(draft: Draft, by: { token: string | undefined } | 'admin') {
    await draft.load('actions')
    const last = [...draft.actions].sort((a, b) => b.step - a.step)[0]
    if (!last) throw new DraftError(409, 'Nothing to take back.')
    if (by !== 'admin' && this.#sideOf(draft, by.token) !== last.side) {
      throw new DraftError(403, 'Only the captain who locked it, or an admin, can take it back.')
    }

    try {
      await db.transaction(async (trx) => {
        const removed = await trx
          .from('draft_actions')
          .where('draft_id', draft.id)
          .where('step', last.step)
          .whereNotExists((later) =>
            later.from('draft_actions as later').where('later.draft_id', draft.id).where('later.step', '>', last.step)
          )
          .delete()
        if (Number(Array.isArray(removed) ? removed[0] : removed) === 0) {
          throw new DraftError(409, 'The draft moved on meanwhile.')
        }
        draft.useTransaction(trx)
        draft.hoverChampionId = null
        draft.stepStartedAt = DateTime.now()
        // Undoing the last pick reopens the draft.
        draft.finishedAt = null
        await draft.save()
      })
    } catch (error) {
      // Reopening clashes with a draft someone started since: that one stands.
      if (lostRace(error)) throw new DraftError(409, 'A new draft has already started.')
      throw error
    }
    // The actions loaded above still hold the one just deleted; view() would
    // otherwise hand it straight back to the client.
    await draft.load('actions')
  }

  async #record(
    draft: Draft,
    side: DraftSide,
    championId: number,
    verdict: { step: number; kind: 'ban' | 'pick'; role: DraftRole | null }
  ) {
    await db.transaction(async (trx) => {
      await DraftActionRow.create(
        { draftId: draft.id, step: verdict.step, side, kind: verdict.kind, championId, role: verdict.role },
        { client: trx }
      )
      draft.useTransaction(trx)
      draft.hoverChampionId = null
      draft.stepStartedAt = DateTime.now()
      if (verdict.step === DRAFT_STEPS.length - 1) draft.finishedAt = DateTime.now()
      await draft.save()
    })
  }

  async view(draft: Draft, options: { burned?: boolean } = {}): Promise<DraftView> {
    if (!draft.$preloaded.actions) await draft.load('actions')
    const actions = this.#actions(draft)
    const index = currentStep(actions)
    return {
      id: draft.id,
      nightId: draft.fearlessNightId,
      serverTime: DateTime.now().toUTC().toISO()!,
      createdAt: draft.createdAt.toUTC().toISO()!,
      stepStartedAt: draft.stepStartedAt.toUTC().toISO()!,
      finishedAt: draft.finishedAt?.toUTC().toISO() ?? null,
      seats: { blue: draft.blueSeat !== null, red: draft.redSeat !== null },
      hover: draft.hoverChampionId,
      current: index === null ? null : { step: index, ...DRAFT_STEPS[index] },
      actions,
      // History does not need it: burned only matters while a draft is played.
      burned: options.burned === false ? [] : await this.#burned(draft),
      toss:
        draft.tossCall && draft.tossResult && draft.tossLandsAt
          ? { call: draft.tossCall, result: draft.tossResult, landsAt: draft.tossLandsAt.toUTC().toISO()! }
          : null,
    }
  }

  async history(group: Group, nightId: number): Promise<DraftView[]> {
    const drafts = await Draft.query()
      .where('group_id', group.id)
      .where('fearless_night_id', nightId)
      .preload('actions')
      .orderBy('id')
    return Promise.all(drafts.map((draft) => this.view(draft, { burned: false })))
  }

  #actions(draft: Draft): DraftAction[] {
    return [...draft.actions]
      .sort((a, b) => a.step - b.step)
      .map((a) => ({ step: a.step, side: a.side, kind: a.kind, championId: a.championId, role: a.role }))
  }

  #sideOf(draft: Draft, token: string | undefined): DraftSide | null {
    if (!token) return null
    const digest = hash(token)
    if (draft.blueSeat === digest) return 'blue'
    if (draft.redSeat === digest) return 'red'
    return null
  }

  /** The side holding this token, if it is that side's turn. */
  #playing(draft: Draft, token: string | undefined): DraftSide {
    const side = this.#sideOf(draft, token)
    if (!side) throw new DraftError(401, 'Take a seat first.')
    const index = currentStep(this.#actions(draft))
    if (index === null) throw new DraftError(409, 'This draft is over.')
    if (DRAFT_STEPS[index].side !== side) throw new DraftError(403, 'Not your turn.')
    return side
  }

  /** Burned champions of the draft's fearless night, while that night runs. */
  async #burned(draft: Draft): Promise<number[]> {
    if (!draft.fearlessNightId) return []
    const cached = burnedCache.get(draft.fearlessNightId)
    if (cached && Date.now() - cached.at < BURNED_TTL_MS) return cached.ids
    const night = await FearlessNight.find(draft.fearlessNightId)
    if (!night) return []
    const board = await new FearlessService().board(night)
    const ids = board.night.active ? board.burned.map((burn) => burn.championId) : []
    burnedCache.set(draft.fearlessNightId, { at: Date.now(), ids })
    return ids
  }
}
