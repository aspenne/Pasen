import { Link } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import type { QueueScope } from '@pasen/shared'

import { ChampionIcon } from '@/components/ChampionIcon'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import type { LiveGame, LiveParticipant, StaticData } from '@/lib/api'
import { spellIcon } from '@/lib/ddragon'
import { duration, rankShort, tierColor, tierCrest } from '@/lib/format'

/**
 * Riot reports the elapsed time only at poll time, so the card counts forward
 * from it. Anything else would show a clock frozen for up to a minute.
 */
function useElapsed(startedAt: string, reportedSeconds: number) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const drift = Math.floor((now - new Date(startedAt).getTime()) / 1000)
  return Math.max(reportedSeconds, drift, 0)
}

/** Where a name in a card leads, when it leads anywhere. */
type Destination = { group: string; scope: QueueScope; exceptSlug?: string }

/**
 * A tracked player's name is a way to their page; anyone else's is just a name.
 * The page you are already on gets no link to itself.
 */
function PlayerLink({
  participant,
  destination,
  className,
  children,
}: {
  participant: LiveParticipant
  destination?: Destination
  className?: string
  children: ReactNode
}) {
  if (!destination || !participant.tracked || !participant.memberSlug || participant.memberSlug === destination.exceptSlug) {
    return <span className={className}>{children}</span>
  }
  return (
    <Link
      to="/$group/players/$member"
      params={{ group: destination.group, member: participant.memberSlug }}
      search={{ scope: destination.scope }}
      className={`${className ?? ''} rounded-[3px] outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent`}
    >
      {children}
    </Link>
  )
}

function SpellPair({
  participant,
  staticData,
}: {
  participant: LiveParticipant
  staticData?: StaticData
}) {
  const spells = [participant.spell1Id, participant.spell2Id]

  return (
    <div className="hidden shrink-0 flex-col gap-[2px] sm:flex">
      {spells.map((id, index) => {
        const spell = staticData?.summonerSpells?.[String(id)]
        const src = spellIcon(staticData?.version ?? null, spell?.slug)
        return (
          <div key={index} className="size-[15px] overflow-hidden rounded-[3px] bg-line-strong">
            {src && <img src={src} alt={spell?.name ?? ''} width={15} height={15} />}
          </div>
        )
      })}
    </div>
  )
}

function PlayerRow({
  participant,
  staticData,
  destination,
}: {
  participant: LiveParticipant
  staticData?: StaticData
  destination?: Destination
}) {
  const crest = tierCrest(participant.rank?.tier)
  const name = participant.displayName ?? participant.riotId ?? 'Unknown player'

  return (
    <div
      className={`flex items-center gap-2 rounded-[4px] px-1.5 py-1 ${
        participant.tracked ? 'bg-accent-soft/50' : ''
      }`}
    >
      <ChampionIcon
        championId={participant.championId}
        championName={String(participant.championId)}
        staticData={staticData}
        size={32}
      />
      <SpellPair participant={participant} staticData={staticData} />

      <div className="min-w-0 flex-1">
        <div
          className={`truncate text-[13px] ${
            participant.tracked ? 'text-accent' : 'text-ink-muted'
          }`}
        >
          <PlayerLink participant={participant} destination={destination}>
            {name}
          </PlayerLink>
        </div>
        <div className="flex items-center gap-1">
          {crest && (
            <img src={crest} alt="" aria-hidden width={13} height={13} className="shrink-0" />
          )}
          <span
            className="tnum truncate text-[11px]"
            style={{ color: tierColor(participant.rank?.tier) }}
          >
            {rankShort(participant.rank)}
          </span>
        </div>
      </div>
    </div>
  )
}

export function LiveGameCard({
  game,
  staticData,
  queueLabel,
  compact = false,
  destination,
}: {
  game: LiveGame
  staticData?: StaticData
  queueLabel: string
  /** Where tracked players' names lead. Without it the names are plain text. */
  destination?: Destination
  /** In a side column: the two sides stack instead of sitting side by side. */
  compact?: boolean
}) {
  const elapsed = useElapsed(game.startedAt, game.lengthSeconds)
  const [open, setOpen] = useState(false)
  const ours = game.participants.filter((p) => p.tracked)
  const teams = [100, 200].map((teamId) => game.participants.filter((p) => p.teamId === teamId))

  return (
    <Accordion
      type="single"
      collapsible
      value={open ? 'lineup' : ''}
      onValueChange={(value) => setOpen(value === 'lineup')}
      className="overflow-hidden rounded-[8px] border border-accent/30 bg-panel"
    >
      <AccordionItem value="lineup" className="border-b-0">
        {/*
          Collapsed by default: the headline is that they are playing, and a
          ten-player line-up on every card would bury the day underneath the
          few games happening right now.

          Who, and on what, sits above the trigger rather than inside it. The
          champion is the first thing anyone wants from a game in progress, and
          the names lead to the players' pages - a link cannot live inside the
          trigger's button, so only the line underneath toggles the line-up.
        */}
        <div className="flex items-start gap-3 px-4 pt-3">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
            {ours.map((participant) => (
              <PlayerLink
                key={participant.puuid ?? `${participant.teamId}:${participant.championId}`}
                participant={participant}
                destination={destination}
                className="flex min-w-0 items-center gap-2"
              >
                <ChampionIcon
                  championId={participant.championId}
                  championName={
                    staticData?.champions?.[String(participant.championId)]?.name ??
                    String(participant.championId)
                  }
                  staticData={staticData}
                  size={34}
                  className="rounded-[9px]"
                />
                <span className="min-w-0">
                  <span className="display block truncate text-[15px] font-semibold text-ink">
                    {participant.displayName ?? participant.riotId}
                  </span>
                  <span className="block truncate text-[11px] font-normal text-ink-dim">
                    {staticData?.champions?.[String(participant.championId)]?.name ?? 'Champion'}
                  </span>
                </span>
              </PlayerLink>
            ))}
          </span>

          <span className="display tnum shrink-0 text-[20px] font-semibold text-accent">
            {duration(elapsed)}
          </span>
        </div>

        <AccordionTrigger className="min-w-0 items-center gap-3 rounded-none px-4 pb-3 pt-2 text-[12px] font-normal text-ink-dim hover:no-underline data-[state=open]:border-b data-[state=open]:border-line">
          <span className="min-w-0 flex-1 truncate text-left">
            {queueLabel} · {open ? 'hide the line-up' : 'see who they are against'}
          </span>
        </AccordionTrigger>

        <AccordionContent className={`grid gap-x-4 gap-y-3 p-3 pb-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
          {teams.map((team, index) => (
            <div key={index}>
              <div className="mb-1.5 px-1.5 text-[10px] uppercase tracking-[0.13em] text-ink-dim">
                {index === 0 ? 'Blue side' : 'Red side'}
              </div>
              <div className="space-y-0.5">
                {team.map((participant) => (
                  <PlayerRow
                    key={participant.puuid ?? `${participant.teamId}:${participant.championId}`}
                    participant={participant}
                    staticData={staticData}
                    destination={destination}
                  />
                ))}
              </div>
            </div>
          ))}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
