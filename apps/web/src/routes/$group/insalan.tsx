import { Link, Outlet, createFileRoute, useSearch } from '@tanstack/react-router'

export const Route = createFileRoute('/$group/insalan')({ component: InsalanLayout })

const TABS = [
  { to: '/$group/insalan', label: 'Road to INSALAN', exact: true },
  { to: '/$group/insalan/teams', label: 'Teams & elo', exact: false },
] as const

/** INSALAN's two pages: the group's climb to the LAN, and every team registered for it. */
function InsalanLayout() {
  const { group } = Route.useParams()
  const { scope } = useSearch({ from: '/$group' })
  return (
    <div className="space-y-5">
      <nav aria-label="INSALAN" className="flex flex-wrap gap-1.5">
        {TABS.map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            params={{ group }}
            search={{ scope }}
            activeOptions={{ exact: tab.exact }}
            className="cut-tab tap display bg-panel-raised px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-muted transition-colors hover:text-ink"
            activeProps={{ className: '!bg-accent !text-on-accent', 'aria-current': 'page' }}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
