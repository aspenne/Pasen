import { createFileRoute, redirect } from '@tanstack/react-router'

/** Insights became Stats; old links still land. */
export const Route = createFileRoute('/$group/insights')({
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/$group/stats', params, search, replace: true })
  },
})
