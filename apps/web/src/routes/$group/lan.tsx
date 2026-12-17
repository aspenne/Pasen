import { Outlet, createFileRoute, useLocation, useSearch } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { PageHeader, PageTabs } from '@/components/layout/PageHeader'
import { api } from '@/lib/api'
import { lanCountdown } from '@/lib/les'

export const Route = createFileRoute('/$group/lan')({ component: LanLayout })

/** The LANs the group is climbing towards: INSALAN's road and teams, and Lyon e-Sport. */
function LanLayout() {
  const { group } = Route.useParams()
  const { scope } = useSearch({ from: '/$group' })
  // The countdown is to the LAN of the open tab: Lyon e-Sport on its own tab, INSALAN otherwise.
  const event = useLocation({ select: (location) => location.pathname.endsWith('/les') }) ? 'les' : 'insalan'
  const { data: board } = useQuery({
    queryKey: ['lan-event', group, event],
    queryFn: () => api.lanEvent(group, event),
    refetchInterval: 5 * 60_000,
  })
  return (
    <div className="flex flex-col gap-[18px]">
      <div className="flex flex-col gap-[18px]">
        <PageHeader title="LAN" subtitle={board ? lanCountdown(board.event) : undefined} queue={false} />
        <PageTabs
          label="LAN"
          tabs={[
            { label: 'Road to INSALAN', to: '/$group/lan', params: { group }, search: { scope }, exact: true },
            { label: 'INSALAN teams', to: '/$group/lan/teams', params: { group }, search: { scope } },
            { label: 'Lyon e-Sport', to: '/$group/lan/les', params: { group }, search: { scope } },
          ]}
        />
      </div>
      <Outlet />
    </div>
  )
}
