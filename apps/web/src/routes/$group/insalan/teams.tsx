import { createFileRoute } from '@tanstack/react-router'

import { InsalanTeamsPage } from '@/components/events/InsalanTeamsPage'

export const Route = createFileRoute('/$group/insalan/teams')({ component: Page })

/** Every team registered for INSALAN, by average elo. */
function Page() {
  const { group } = Route.useParams()
  return <InsalanTeamsPage group={group} />
}
