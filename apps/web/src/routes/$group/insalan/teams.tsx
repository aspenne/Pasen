import { createFileRoute, redirect } from '@tanstack/react-router'

/** INSALAN teams is a tab of LAN now; old links still land. */
export const Route = createFileRoute('/$group/insalan/teams')({
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/$group/lan/teams', params, search, replace: true })
  },
})
