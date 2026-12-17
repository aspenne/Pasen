import { createFileRoute, redirect } from '@tanstack/react-router'

/** Lyon e-Sport is a tab of LAN now; old links still land. */
export const Route = createFileRoute('/$group/les')({
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/$group/lan/les', params, search, replace: true })
  },
})
