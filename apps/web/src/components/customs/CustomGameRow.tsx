import { Link } from '@tanstack/react-router'
import type { QueueScope } from '@pasen/shared'
import { ArrowRightIcon, ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'

import { ChampionIcon } from '@/components/ChampionIcon'
import type { CustomGame, CustomTeam, StaticData } from '@/lib/api'
import { customResult, customTitle } from '@/lib/customs'
import { duration } from '@/lib/format'

/**
 * One custom in the list. Folded, it is a line: name, when, how long, the
 * kill score and who won. Unfolded, both teams side by side, without leaving
 * the page; the full scoreboard is a link away.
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
        className="group flex min-h-[58px] w-full flex-wrap items-center gap-x-6 gap-y-1 py-2 text-left"
      >
        <span className="flex min-w-0 flex-1 basis-[220px] items-center gap-2">
          <span className="truncate text-[16px] font-semibold text-ink group-hover:text-link">{customTitle(game)}</span>
          {game.againstBots && (
            <span className="shrink-0 rounded-[6px] bg-panel-raised px-1.5 py-0.5 text-[12px] font-semibold text-ink-muted">
              vs bots
            </span>
          )}
        </span>
        <span className="w-[160px] shrink-0 text-[15px] font-medium text-ink-muted">
          {new Date(game.playedAt).toLocaleString('en-GB', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            timeZone: timezone,
          })}
        </span>
        <span className="tnum hidden w-[60px] shrink-0 text-right text-[15px] font-medium text-ink-muted sm:block">
          {duration(game.duration)}
        </span>
        <span className="tnum hidden w-[90px] shrink-0 text-right text-[15px] font-bold text-ink sm:block">
          {blue && red ? `${blue.kills} – ${red.kills}` : ''}
        </span>
        <span
          className={`w-[130px] shrink-0 text-[15px] font-semibold ${result.tone === 'text-ink-dim' ? 'text-ink-muted' : 'text-ink'}`}
        >
          {result.text}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={`size-[18px] shrink-0 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`}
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
