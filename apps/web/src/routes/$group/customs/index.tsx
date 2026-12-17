import { createFileRoute, useParams, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { CustomGameRow } from '@/components/customs/CustomGameRow'
import { CustomPlayers, CustomRecords, type IconOf } from '@/components/customs/CustomsPanels'
import { CustomsHeader } from '@/components/customs/CustomsHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { api } from '@/lib/api'
import { useStaticData } from '@/lib/ddragon'
import { ChevronDownIcon } from 'lucide-react'

type Tab = 'players' | 'records'
const GAME_PREVIEW = 20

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
  const shown = all ? games : games.slice(0, GAME_PREVIEW)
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
          <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
            No custom captured yet. Run the agent during a custom, then upload the file from the admin.
          </p>
        ) : (
          <section className="rounded-[12px] bg-panel px-5 pt-1.5 pb-2">
            <ul className="divide-y divide-line">
              {shown.map((game) => (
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
            {games.length > shown.length && (
              <button
                type="button"
                onClick={() => setAll(true)}
                className="flex h-10 items-center gap-2 border-t border-line text-[15px] font-semibold text-link hover:text-ink"
              >
                Show all {games.length} games
                <ChevronDownIcon className="size-[17px]" aria-hidden />
              </button>
            )}
          </section>
        ))}
    </div>
  )
}
