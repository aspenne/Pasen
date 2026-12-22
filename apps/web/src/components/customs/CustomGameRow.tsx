import { Link } from '@tanstack/react-router'
import type { QueueScope } from '@pasen/shared'
import { ArrowRightIcon, ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'

import { ChampionIcon } from '@/components/ChampionIcon'
import type { CustomGame, CustomTeam, StaticData } from '@/lib/api'
import { customName, customResult } from '@/lib/customs'
import { clockTime, duration } from '@/lib/format'

/**
 * One custom in the list. Folded, it is both teams as their champions either
 * side of the kill score. Unfolded, who played what, without leaving the page;
 * the full scoreboard is a link away.
 */
export function CustomGameRow({
  game,
  group,
  scope,
  timezone,
  staticData,
}: {
  game: CustomGame
  group: string
  scope: QueueScope
  timezone: string
  staticData?: StaticData
}) {
  const [open, setOpen] = useState(false)
  const result = customResult(game)
  const name = customName(game)
  const panelId = `custom-${game.id}-teams`
  const blue = game.teams.find((team) => team.side === 'ORDER')
  const red = game.teams.find((team) => team.side === 'CHAOS')

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 py-3 text-left hover:opacity-90"
      >
        <span className="tnum order-1 w-[52px] shrink-0 text-[15px] font-medium text-ink-muted">
          {clockTime(game.playedAt, timezone)}
        </span>
        <TeamIcons team={blue} staticData={staticData} className="order-5 @[760px]:order-2 @[760px]:justify-end" />
        <span className="order-2 flex flex-1 flex-col items-center @[760px]:order-3 @[760px]:w-[150px] @[760px]:flex-none">
          {blue && red && (
            <span className="tnum text-[20px] leading-tight text-ink-muted">
              <Kills team={blue} /> – <Kills team={red} />
            </span>
          )}
          <span className="text-center text-[13px] font-medium text-ink-muted">
            {result.text}
            {game.againstBots && ', vs bots'}
          </span>
          {name && <span className="max-w-full truncate text-[13px] font-semibold text-ink">{name}</span>}
        </span>
        <TeamIcons team={red} staticData={staticData} className="order-6 @[760px]:order-4" />
        <span className="tnum order-3 w-[44px] shrink-0 text-right text-[15px] font-medium text-ink-muted @[760px]:order-5">
          {duration(game.duration)}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={`order-4 size-[18px] shrink-0 text-ink-muted transition-transform @[760px]:order-6 ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div id={panelId} className="mb-2.5 flex flex-col gap-1 rounded-[10px] bg-ground px-[18px] pt-3 pb-2">
          <div className="grid gap-x-12 gap-y-3 min-[1000px]:grid-cols-2">
            {[blue, red].map(
              (team) => team && <TeamList key={team.side} team={team} group={group} scope={scope} staticData={staticData} />,
            )}
          </div>
          <Link
            to="/$group/customs/$id"
            params={{ group, id: String(game.id) }}
            search={{ scope }}
            className="flex h-10 items-center gap-2 self-start text-[15px] font-semibold text-link hover:text-ink"
          >
            Full scoreboard
            <ArrowRightIcon className="size-[17px]" aria-hidden />
          </Link>
        </div>
      )}
    </li>
  )
}

/** A side's kills, heavier for the side that won. */
function Kills({ team }: { team: CustomTeam }) {
  return <span className={team.won ? 'font-bold text-ink' : 'font-medium'}>{team.kills}</span>
}

/** A side as its champions, the beaten one held back. A line of its own on a phone. */
function TeamIcons({ team, staticData, className }: { team?: CustomTeam; staticData?: StaticData; className: string }) {
  return (
    <span
      className={`flex basis-full items-center gap-1.5 @[760px]:basis-0 @[760px]:flex-1 ${className} ${
        team?.won === false ? 'opacity-55' : ''
      }`}
    >
      <span className="w-9 text-[13px] font-medium text-ink-muted @[760px]:hidden">
        {team?.side === 'ORDER' ? 'Blue' : 'Red'}
      </span>
      {team?.players.map((player) => (
        <ChampionIcon
          key={player.riotId}
          championId={player.championId}
          championName={player.championName}
          staticData={staticData}
          size={36}
          className="!rounded-[8px]"
        />
      ))}
    </span>
  )
}

function TeamList({
  team,
  group,
  scope,
  staticData,
}: {
  team: CustomTeam
  group: string
  scope: QueueScope
  staticData?: StaticData
}) {
  const blue = team.side === 'ORDER'
  return (
    <section aria-label={blue ? 'Blue side' : 'Red side'} className="min-w-0">
      <h3 className="flex h-8 items-center gap-3">
        <span className="text-[16px] font-bold text-ink">{blue ? 'Blue side' : 'Red side'}</span>
        {team.won !== null && (
          <span className={`text-[14px] font-bold ${team.won ? 'text-win' : 'text-loss'}`}>{team.won ? 'Won' : 'Lost'}</span>
        )}
      </h3>
      <ul>
        {team.players.map((player) => (
          <li key={player.riotId} className="flex h-11 items-center gap-4">
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <ChampionIcon
                championId={player.championId}
                championName={player.championName}
                staticData={staticData}
                size={32}
                className="!rounded-[8px]"
              />
              <span className="flex min-w-0 flex-col gap-px">
                {player.memberSlug ? (
                  <Link
                    to="/$group/players/$member"
                    params={{ group, member: player.memberSlug }}
                    search={{ scope }}
                    className="truncate text-[15px] font-semibold text-ink hover:text-link"
                  >
                    {player.displayName ?? player.name}
                  </Link>
                ) : (
                  <span className={`truncate text-[15px] font-semibold ${player.isBot ? 'text-ink-muted' : 'text-ink'}`}>
                    {player.displayName ?? player.name}
                    {player.isBot && ' (bot)'}
                  </span>
                )}
                <span className="truncate text-[13px] font-medium text-ink-muted">{player.championName}</span>
              </span>
            </span>
            <span className="tnum w-[96px] shrink-0 text-right text-[15px] font-bold text-ink">
              {player.kills} / {player.deaths} / {player.assists}
            </span>
            <span className="tnum hidden w-[64px] shrink-0 text-right text-[15px] font-medium text-ink-muted min-[420px]:block">
              {player.cs} CS
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
