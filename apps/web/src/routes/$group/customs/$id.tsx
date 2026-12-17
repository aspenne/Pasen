import { ArrowLeftIcon } from 'lucide-react'
import { Link, createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { CustomScoreboard } from '@/components/customs/CustomScoreboard'
import { CustomTitle } from '@/components/customs/CustomTitle'
import { WinnerControl } from '@/components/customs/WinnerControl'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useStaticData } from '@/lib/ddragon'
import { duration } from '@/lib/format'

export const Route = createFileRoute('/$group/customs/$id')({ component: CustomGamePage })

function CustomGamePage() {
  const { group, id } = useParams({ from: '/$group/customs/$id' })
  const { scope } = useSearch({ from: '/$group' })

  const { data: staticData } = useStaticData()
  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  // Shares the admin page's key: signed in there, the control shows up here.
  const { data: session } = useQuery({ queryKey: ['session'], queryFn: api.session })
  const { data: game, isPending, error } = useQuery({
    queryKey: ['custom', group, id],
    queryFn: () => api.customGame(group, Number(id)),
    // A captured game never changes after upload.
    staleTime: Number.POSITIVE_INFINITY,
  })

  const back = (
    <Link
      to="/$group/customs"
      params={{ group }}
      search={{ scope }}
      className="tap inline-flex h-10 items-center gap-2 self-start text-[15px] font-medium text-ink-muted transition-colors hover:text-ink"
    >
      <ArrowLeftIcon className="size-[17px]" aria-hidden />
      Customs
    </Link>
  )

  if (isPending) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Skeleton className="h-[90px]" />
        <div className="grid gap-3 @3xl:grid-cols-2">
          <Skeleton className="h-[380px]" />
          <Skeleton className="h-[380px]" />
        </div>
      </div>
    )
  }

  if (error || !game) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
          That custom is not in this group.
        </p>
      </div>
    )
  }

  const timezone = overview?.timezone ?? 'Europe/Paris'
  const winner = game.teams.find((team) => team.won)

  return (
    <div className="flex flex-col gap-[18px]">
      {back}

      <header className="flex flex-col gap-1">
        <CustomTitle game={game} group={group} editable={Boolean(session?.admin)} />
        <p className="tnum text-[15px] font-medium text-ink-muted">
          {new Date(game.playedAt).toLocaleDateString('en-GB', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            timeZone: timezone,
          })}
          {' at '}
          {new Date(game.playedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: timezone })}
          {`, ${duration(game.duration)} long`}
          {game.firstBlood && `, first blood to ${game.firstBlood}`}
          {game.againstBots && ', against bots'}
        </p>
        {/*
          Where the result came from, stated rather than implied: the capture
          only knows whether the person running the agent won, and nothing at
          all when it was saved from the window closing.
        */}
        <p className="text-[14px] font-medium text-ink-muted">
          {game.resultKnown && winner
            ? `${winner.side === 'ORDER' ? 'Blue' : 'Red'} side won${
                game.resultSource === 'manual' ? ', decided by hand' : ', from the capture'
              }`
            : 'The capture ended before the game did, so the result is unknown'}
          {game.capturedBy && `. Captured by ${game.capturedBy.split('#')[0]}`}
        </p>
      </header>

      {session?.admin && <WinnerControl game={game} group={group} />}

      <div className="flex flex-col gap-[18px]">
        {game.teams.map((team) => (
          <CustomScoreboard
            key={team.side}
            team={team}
            staticData={staticData}
            groupSlug={group}
            duration={game.duration}
          />
        ))}
      </div>
    </div>
  )
}
