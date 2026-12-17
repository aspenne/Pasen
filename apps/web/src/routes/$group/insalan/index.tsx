import { createFileRoute, redirect } from '@tanstack/react-router'

/** Road to INSALAN is the first tab of LAN now; old links still land. */
export const Route = createFileRoute('/$group/insalan/')({
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/$group/lan', params, search, replace: true })
  },
})
