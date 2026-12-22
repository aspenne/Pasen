import { createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { CustomGameRow } from '@/components/customs/CustomGameRow'
import { CustomPlayers, CustomRecords, type IconOf } from '@/components/customs/CustomsPanels'
import { CustomsHeader } from '@/components/customs/CustomsHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type CustomGame } from '@/lib/api'
import { customNights } from '@/lib/customs'
import { useStaticData } from '@/lib/ddragon'
import { ChevronDownIcon } from 'lucide-react'

type Tab = 'players' | 'records'
/** About this many games at first, always ending on a whole night. */
const GAME_PREVIEW = 12

function wholeNights(games: CustomGame[], timezone: string): CustomGame[] {
  const shown: CustomGame[] = []
  for (const night of customNights(games, timezone)) {
    if (shown.length >= GAME_PREVIEW) break
    shown.push(...night.games)
  }
  return shown
}

/** "Friday 11 December", with the year once it is not this one. */
function nightTitle(date: string): string {
  const day = new Date(`${date}T12:00:00Z`)
  return day.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: day.getUTCFullYear() === new Date().getFullYear() ? undefined : 'numeric',
    timeZone: 'UTC',
  })
}

/** Games, then each tab in the URL, so a table can be linked to. */
export const Route = createFileRoute('/$group/customs/')({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } =>
    search.tab === 'players' || search.tab === 'records' ? { tab: search.tab } : {},
  component: CustomsPage,
})

function CustomsPage() {
  const { group } = useParams({ from: '/$group/customs/' })
  const { scope } = useSearch({ from: '/$group' })
  const { tab } = Route.useSearch()
  const [all, setAll] = useState(false)

  const { data: overview } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })
  const { data, isPending } = useQuery({
    queryKey: ['customs', group],
    queryFn: () => api.customGames(group),
  })
  const { data: standings } = useQuery({
    queryKey: ['customs', group, 'standings'],
    queryFn: () => api.customStandings(group),
    enabled: tab === 'players',
  })
  const { data: dashboard } = useQuery({
    queryKey: ['customs', group, 'dashboard'],
    queryFn: () => api.customDashboard(group),
    enabled: tab !== undefined,
  })
  const { data: staticData } = useStaticData()

  const timezone = overview?.timezone ?? 'Europe/Paris'
  const icons = new Map(overview?.members.map((member) => [member.slug, member.accounts[0]?.profileIconId ?? null]))
  const iconOf: IconOf = (slug) => (slug ? (icons.get(slug) ?? null) : null)
  const games = data?.games ?? []
  const shown = all ? games : wholeNights(games, timezone)
  const players = new Set(
    games.flatMap((game) => game.teams.flatMap((team) => team.players.filter((p) => !p.isBot).map((p) => p.riotId))),
  ).size

  const loading = <Skeleton className="h-[420px] rounded-[12px]" />

  return (
    <div className="flex flex-col gap-[18px]">
      <CustomsHeader
        group={group}
        scope={scope}
        subtitle={
          data
            ? `${games.length} ${games.length === 1 ? 'game' : 'games'}, ${players} ${players === 1 ? 'player' : 'players'}`
            : undefined
        }
      />

      {tab === 'players' &&
        (dashboard && standings ? (
          <CustomPlayers
            dashboard={dashboard}
            standings={standings}
            group={group}
            iconOf={iconOf}
            version={staticData?.version ?? undefined}
          />
        ) : (
          loading
        ))}

      {tab === 'records' &&
        (dashboard ? <CustomRecords dashboard={dashboard} group={group} scope={scope} staticData={staticData} /> : loading)}

      {tab === undefined &&
        (isPending ? (
          loading
        ) : games.length === 0 ? (
          <p className="panel px-5 py-4 text-[15px] text-ink-muted">
            No custom captured yet. Run the agent during a custom, then upload the file from the admin.
          </p>
        ) : (
          <>
            {customNights(shown, timezone).map((night) => (
              <section key={night.date} aria-labelledby={`night-${night.date}`} className="panel px-5 pt-4 pb-1">
                <h2 id={`night-${night.date}`} className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-[18px] font-bold text-ink">{nightTitle(night.date)}</span>
                  <span className="text-[14px] font-medium text-ink-muted">
                    {night.games.length} {night.games.length === 1 ? 'game' : 'games'}, blue won {night.blueWins}, red won{' '}
                    {night.redWins}
                  </span>
                </h2>
                <ul className="mt-1 divide-y divide-line">
                  {night.games.map((game) => (
                    <CustomGameRow
                      key={game.id}
                      game={game}
                      group={group}
                      scope={scope}
                      timezone={timezone}
                      staticData={staticData}
                    />
                  ))}
                </ul>
              </section>
            ))}
            {games.length > shown.length && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="tap control flex h-10 items-center gap-2 self-start px-4 text-[15px] font-semibold text-ink hover:bg-panel-raised"
              >
                Show all {games.length} games
                <ChevronDownIcon className="size-[17px]" aria-hidden />
              </button>
            )}
          </>
        ))}
    </div>
  )
}
