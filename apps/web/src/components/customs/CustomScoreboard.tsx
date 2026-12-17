import { Link } from '@tanstack/react-router'

import { ChampionIcon } from '@/components/ChampionIcon'
import { ItemRow } from '@/components/ItemRow'
import { RunePair } from '@/components/RunePair'
import type { CustomTeam, StaticData } from '@/lib/api'
import { csLine, kda, positionLabel } from '@/lib/format'
import { CUSTOM_SCOPE } from '@/lib/customs'

const SIDE_NAMES = { ORDER: 'Blue side', CHAOS: 'Red side' } as const

/** Only the ones worth pointing at: a double kill is a Tuesday. */
const MULTIKILLS: Record<number, string> = { 3: 'Triple', 4: 'Quadra', 5: 'Penta' }

const OBJECTIVES = [
  ['turrets', 'turrets'],
  ['inhibitors', 'inhibitors'],
  ['dragons', 'dragons'],
  ['grubs', 'grubs'],
  ['heralds', 'heralds'],
  ['barons', 'barons'],
] as const

/**
 * One side of a captured custom.
 *
 * Deliberately not the match scoreboard with blanks in it: a Live Client
 * capture has no gold and no damage, and a column of zeros would state
 * something false. What it does carry - level, ward score, the best multikill -
 * takes their place.
 */
export function CustomScoreboard({
  team,
  staticData,
  groupSlug,
  duration,
}: {
  team: CustomTeam
  staticData?: StaticData
  groupSlug: string
  /** The game's length in seconds, for CS per minute. */
  duration: number
}) {
  const verdict =
    team.won === null ? null : team.won ? (
      <span className="text-[15px] font-bold text-win">Won</span>
    ) : (
      <span className="text-[15px] font-bold text-loss">Lost</span>
    )

  const taken = OBJECTIVES.filter(([key]) => team.objectives[key] > 0)

  return (
    /*
     * A container, because the question is how wide this panel is, not how
     * wide the screen is: two panels side by side on a 1280px screen are each
     * narrower than one alone on a tablet, and the item row is the first thing
     * that should give.
     */
    <section
      className="@container min-w-0 rounded-[12px] bg-panel px-5 pt-4 pb-2"
    >
      <header className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="text-[19px] font-bold text-ink">
          {SIDE_NAMES[team.side]}
        </h2>
        {verdict}
        <span className="tnum ml-auto text-[15px] font-bold text-ink">{team.kills} kills</span>
      </header>

      {taken.length > 0 && (
        <p className="tnum flex flex-wrap gap-x-5 pt-1 pb-2 text-[14px] font-medium text-ink-muted">
          {taken.map(([key, label]) => (
            <span key={key}>
              {team.objectives[key]} {label}
            </span>
          ))}
        </p>
      )}

      <ul className="mt-1 divide-y divide-line">
        {team.players.map((player) => {
          const multikill = MULTIKILLS[player.bestMultikill]
          return (
            <li
              key={`${player.riotId}-${player.championName}`}
              className="flex min-h-[58px] flex-wrap items-center gap-x-4 gap-y-1.5 py-2"
            >
              <ChampionIcon
                championId={player.championId}
                championName={player.championName}
                staticData={staticData}
                size={34}
              />

              {/*
                A floor under the name, so on a narrow panel it is the score
                that drops to a second line - not the name that shrinks to a
                few letters.
              */}
              <div className="min-w-[8rem] flex-1">
                <div className="flex min-w-0 items-baseline gap-2">
                  {player.memberSlug ? (
                    <Link
                      to="/$group/players/$member"
                      params={{ group: groupSlug, member: player.memberSlug }}
                      // A player opened from the customs opens on their customs.
                      search={{ scope: CUSTOM_SCOPE }}
                      className="truncate text-[15px] font-semibold text-ink transition-colors hover:text-link"
                    >
                      {player.displayName ?? player.name}
                    </Link>
                  ) : (
                    <span
                      className={`display truncate text-[15px] font-semibold ${
                        player.isBot ? 'text-ink-dim' : 'text-ink-muted'
                      }`}
                    >
                      {player.isBot ? player.championName : player.name}
                    </span>
                  )}
                  {player.isBot && (
                    <span className="shrink-0 rounded-[3px] border border-line-strong px-1 text-[10px] uppercase tracking-[0.1em] text-ink-dim">
                      Bot
                    </span>
                  )}
                  {multikill && (
                    <span className="cut-plate display shrink-0 bg-accent px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-on-accent">
                      {multikill}
                    </span>
                  )}
                </div>
                <div className="truncate text-[13px] font-medium text-ink-muted">
                  {player.isBot ? 'Bot' : player.championName}
                  {positionLabel(player.position) && ` · ${positionLabel(player.position)}`}
                  {` · level ${player.level}`}
                </div>
              </div>

              <RunePair perks={player.perks} staticData={staticData} size={20} />

              <div className="hidden shrink-0 @xl:block">
                <ItemRow items={player.items} staticData={staticData} />
              </div>

              <div className="ml-auto w-[96px] shrink-0 text-right">
                <div className="tnum text-[15px] font-bold text-ink">
                  {player.kills} / {player.deaths} / {player.assists}
                </div>
                <div className="tnum text-[13px] font-medium text-ink-muted">
                  {kda(player.kills, player.deaths, player.assists)} · {csLine(player.cs, duration)}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
