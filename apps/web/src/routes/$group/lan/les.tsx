import { createFileRoute } from '@tanstack/react-router'

import { LanEventPage } from '@/components/events/LanEventPage'

export const Route = createFileRoute('/$group/lan/les')({ component: Page })

/** Road to Lyon e-Sport. */
function Page() {
  const { group } = Route.useParams()
  return <LanEventPage group={group} event="les" />
}
