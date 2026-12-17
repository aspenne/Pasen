import { createFileRoute, redirect } from '@tanstack/react-router'

/** Fearless is a tab of Customs now; old links still land. */
export const Route = createFileRoute('/$group/fearless')({
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/$group/customs/fearless', params, search, replace: true })
  },
})
