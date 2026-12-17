import { useState } from 'react'

import type { RouletteSeat, RouletteSide } from '@/lib/api'

type Teams = Record<RouletteSide, RouletteSeat[]>
type Member = { slug: string; displayName: string; riotId: string }

const TEAM_SIZE = 5
const SIDE_LABEL: Record<RouletteSide, string> = { blue: 'Blue side', red: 'Red side' }
const other = (side: RouletteSide): RouletteSide => (side === 'blue' ? 'red' : 'blue')
const short = (seat: RouletteSeat) => seat.name.split('#')[0]

/**
 * Setting the teams by hand: for a lobby nobody had the app open in, or to
 * fix what it read. Members are added by Riot ID; the server finds their
 * account from it, so their card shows like everyone else's.
 */
export function TeamEditor({
  teams,
  members,
  onSave,
  saving,
}: {
  teams: Teams
  members: Member[]
  onSave: (teams: Teams) => void
  saving: boolean
}) {
  const [draft, setDraft] = useState<Teams>(teams)
  const [picked, setPicked] = useState('')

  const taken = new Set([...draft.blue, ...draft.red].map((seat) => seat.name.toLowerCase()))
  const available = members.filter((member) => !taken.has(member.riotId.toLowerCase()))

  const move = (side: RouletteSide, index: number) =>
    setDraft((current) => ({
      ...current,
      [side]: current[side].filter((_, i) => i !== index),
      [other(side)]: [...current[other(side)], current[side][index]],
    }))
  const remove = (side: RouletteSide, index: number) =>
    setDraft((current) => ({ ...current, [side]: current[side].filter((_, i) => i !== index) }))
  const add = (side: RouletteSide) => {
    const member = members.find((entry) => entry.slug === picked)
    if (!member) return
    setDraft((current) => ({ ...current, [side]: [...current[side], { puuid: null, name: member.riotId, bot: false }] }))
    setPicked('')
  }

  return (
    <section className="flex flex-col gap-4 rounded-[12px] bg-panel px-5 py-[18px]">
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {(['blue', 'red'] as const).map((side) => (
          <div key={side} className="flex flex-col gap-2">
            <h3 className="text-[17px] font-bold text-ink">
              {SIDE_LABEL[side]} <span className="text-[15px] font-medium text-ink-muted">{draft[side].length} of {TEAM_SIZE}</span>
            </h3>
            <ul className="divide-y divide-line">
              {draft[side].map((seat, index) => (
                <li key={`${seat.name}-${index}`} className="flex h-11 items-center gap-3 text-[15px]">
                  <span className="min-w-0 flex-1 truncate font-medium text-ink">{seat.name}</span>
                  <button
                    type="button"
                    aria-label={`Move ${short(seat)} to ${other(side)}`}
                    disabled={draft[other(side)].length >= TEAM_SIZE}
                    onClick={() => move(side, index)}
                    className="tap text-[14px] font-semibold text-link hover:text-ink disabled:opacity-40"
                  >
                    {side === 'blue' ? '→ Red' : '← Blue'}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${short(seat)}`}
                    onClick={() => remove(side, index)}
                    className="tap text-[14px] font-semibold text-ink-muted hover:text-loss"
                  >
                    Remove
                  </button>
                </li>
              ))}
              {draft[side].length === 0 && <li className="py-2 text-[15px] text-ink-muted">Nobody yet.</li>}
            </ul>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <select
          aria-label="Member to add"
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
          className="tap h-10 min-w-0 flex-1 rounded-[8px] border border-line bg-ground px-3 text-[15px] text-ink"
        >
          <option value="">Add a member…</option>
          {available.map((member) => (
            <option key={member.slug} value={member.slug}>
              {member.displayName}
            </option>
          ))}
        </select>
        {(['blue', 'red'] as const).map((side) => (
          <button
            key={side}
            type="button"
            aria-label={`Add to ${side}`}
            disabled={!picked || draft[side].length >= TEAM_SIZE}
            onClick={() => add(side)}
            className="tap h-10 rounded-[8px] bg-panel-raised px-4 text-[15px] font-semibold text-ink hover:bg-line-strong disabled:opacity-40"
          >
            {side === 'blue' ? '+ Blue' : '+ Red'}
          </button>
        ))}
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(draft)}
          className="tap ml-auto h-10 rounded-[8px] bg-accent px-4 text-[15px] font-bold text-on-accent disabled:opacity-60"
        >
          Save teams
        </button>
      </div>
    </section>
  )
}
