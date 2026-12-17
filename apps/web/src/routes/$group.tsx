import { Link, Outlet, createFileRoute, useNavigate, useParams, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { QUEUE_SCOPES, SITE_SCOPE, type QueueScope } from '@pasen/shared'

import { BottomBar } from '@/components/layout/BottomBar'
import { ShellProvider } from '@/components/layout/shell'
import { InGameBar, Sidebar } from '@/components/layout/Sidebar'
import { JumpToButton, JumpToDialog } from '@/components/nav/JumpTo'
import { ScopeSelect } from '@/components/ScopeSelect'
import { api } from '@/lib/api'
import { useStaticData } from '@/lib/ddragon'
import { sectionOf } from '@/lib/nav'

/**
 * The scope lives in the URL rather than in component state, so it survives
 * navigation between pages, comes back on a reload, and travels when someone
 * pastes a link into the group chat.
 */
export const Route = createFileRoute('/$group')({
  validateSearch: (search: Record<string, unknown>): { scope: QueueScope } => ({
    scope: QUEUE_SCOPES.includes(search.scope as QueueScope)
      ? (search.scope as QueueScope)
      : SITE_SCOPE,
  }),
  component: GroupLayout,
})

function GroupLayout() {
  const { group } = useParams({ from: '/$group' })
  const { scope } = Route.useSearch()
  /*
   * Unbound, because this header renders over the group's child routes too.
   * Pinning `from` to '/$group' made every scope change resolve back to the
   * group index, dropping whoever's page you were reading.
   */
  const navigate = useNavigate()

  const { data, error, isPending } = useQuery({
    queryKey: ['group', group, scope],
    queryFn: () => api.group(group, { scope }),
  })

  // Shares the admin page's key: signed in there, the menu leads back to it.
  const { data: session } = useQuery({ queryKey: ['session'], queryFn: api.session })

  const { data: status } = useQuery({
    queryKey: ['status'],
    queryFn: () => api.status(),
    refetchInterval: 5 * 60_000,
  })

  const { data: live } = useQuery({
    queryKey: ['live', group],
    queryFn: () => api.live(group),
    refetchInterval: 20_000,
  })

  const { data: staticData } = useStaticData()
  const [searching, setSearching] = useState(false)

  const pathname = useRouterState({ select: (state) => state.location.pathname })
  if (pathname.endsWith('/draft')) {
    return (
      <div className="min-h-screen bg-ground text-ink">
        <Outlet />
      </div>
    )
  }

  const active = sectionOf(pathname, group)
  const queue = (
    <ScopeSelect
      value={scope}
      onChange={(next) =>
        navigate({
          // '.' is wherever the reader already is; only the scope moves.
          to: '.',
          search: (prev) => ({ ...prev, scope: next }),
          // replace, not push: flipping a filter is not a place to go back to.
          replace: true,
        })
      }
    />
  )
  const search = <JumpToButton onOpen={() => setSearching(true)} />
  const members = data?.members ?? []
  const games = live?.games ?? []

  return (
    <div className="flex min-h-screen bg-ground text-ink">
      <Sidebar
        group={group}
        groupName={isPending ? undefined : data?.name}
        scope={scope}
        active={active}
        members={members}
        games={games}
        staticData={staticData}
        session={session}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-[96px] min-[900px]:pb-0">
        {status?.ingestion.paused && (
          /*
           * The site's worst failure is the quiet one: pages keep working while
           * nothing new arrives, and nobody can tell "nobody played" from "we
           * stopped being able to look".
           */
          <p className="flex flex-wrap items-baseline gap-x-2 bg-loss-soft px-7 py-2.5 text-[14px] text-ink">
            <span className="font-semibold">Riot stopped accepting our key</span>
            {status.ingestion.since && (
              <span className="text-ink-muted">
                on{' '}
                {new Date(status.ingestion.since).toLocaleString('en-GB', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
            <span className="text-ink-muted">
              · nothing new has come in since, so everything below is what we already held.
            </span>
          </p>
        )}

        <ShellProvider queue={queue} search={search}>
          {(claimed) => (
            <>
              {/*
                The tools every page shares. A page with a header places them
                beside its title; without one, they get a line of their own. On
                a phone the group and the search always lead.
              */}
              <div
                className={`flex items-center justify-between gap-3 px-4 pt-3.5 min-[900px]:justify-end min-[900px]:px-7 min-[900px]:pt-7 ${
                  claimed ? 'min-[900px]:hidden' : ''
                }`}
              >
                <Link to="/" className="text-[22px] font-bold text-ink min-[900px]:hidden">
                  {data?.name ?? 'Pasen'}
                </Link>
                <div className="flex items-center gap-2.5">
                  {!claimed && queue}
                  {search}
                </div>
              </div>

              <div className="px-4 pt-3.5 min-[900px]:hidden">
                <InGameBar group={group} scope={scope} games={games} members={members} staticData={staticData} />
              </div>

              <main className={`@container min-w-0 flex-1 px-4 pt-4 pb-7 min-[900px]:px-7 ${claimed ? 'min-[900px]:pt-7' : ''}`}>
                {error ? (
                  <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
                    No group called “{group}”.
                  </p>
                ) : (
                  <Outlet />
                )}
              </main>
            </>
          )}
        </ShellProvider>
      </div>

      <BottomBar group={group} scope={scope} active={active} />
      <JumpToDialog group={group} members={members} scope={scope} open={searching} setOpen={setSearching} />
    </div>
  )
}
