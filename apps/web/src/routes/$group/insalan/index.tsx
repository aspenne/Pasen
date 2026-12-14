import { createFileRoute } from '@tanstack/react-router'

import { LanEventPage } from '@/components/events/LanEventPage'

export const Route = createFileRoute('/$group/insalan/')({ component: Page })

/** Road to INSALAN. */
function Page() {
  const { group } = Route.useParams()
  return <LanEventPage group={group} event="insalan" />
}
