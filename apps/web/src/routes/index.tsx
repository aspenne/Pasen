import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { SITE_SCOPE } from '@pasen/shared'
import { Gamepad2Icon } from 'lucide-react'

import { Skeleton } from '@/components/ui/skeleton'
import { api, type GroupCard, type StaticData } from '@/lib/api'
import { profileIcon, useStaticData } from '@/lib/ddragon'
import { groupSignals, type GroupSignal } from '@/lib/directory'

export const Route = createFileRoute('/')({ component: FrontPage })

/** Avatars shown before the rest are folded into "+3". */
const FACES = 8

/**
 * The way in: every group, and what is happening in each right now.
 *
 * It used to redirect straight to the one group there was, which left the
 * PASEN mark in every header pointing back at the page you were already on.
 */
function FrontPage() {
  const { data: staticData } = useStaticData()
  const { data, isPending, isError } = useQuery({
    queryKey: ['groups'],
    queryFn: api.groups,
    // Someone starting a game should show up without a reload.
    refetchInterval: 60_000,
  })

  const { data: session } = useQuery({ queryKey: ['session'], queryFn: api.session })

  return (
    <div className="min-h-screen bg-ground text-ink">
      <div className="mx-auto flex max-w-[1120px] flex-col px-5 py-7 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <span className="text-[28px] font-bold text-ink">Pasen</span>
          <Link
            to="/account"
            className="flex h-10 items-center rounded-[8px] bg-panel px-4 text-[15px] font-semibold text-ink transition-colors hover:bg-panel-raised"
          >
            {session?.authenticated ? 'Account' : 'Sign in'}
          </Link>
        </header>

        <main className="flex flex-col gap-7 pt-16 sm:pt-24">
          <div className="flex flex-col gap-2.5">
            <h1 className="text-[34px] leading-tight font-bold text-ink">Groups</h1>
            <p className="max-w-[620px] text-[17px] leading-[1.45] font-medium text-ink-muted">
              League of Legends stats for groups of friends: who played today, who is in a game now, and how the
              customs went.
            </p>
          </div>

          {isPending ? (
            <Skeleton className="h-[96px] rounded-[12px]" />
          ) : isError || !data ? (
            <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">
              Could not load the groups. Reload the page in a moment.
            </p>
          ) : data.groups.length === 0 ? (
            <p className="rounded-[12px] bg-panel px-5 py-4 text-[15px] text-ink-muted">No group yet.</p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {data.groups.map((group) => (
                <li key={group.slug}>
                  <GroupTile group={group} staticData={staticData} />
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </div>
  )
}

function GroupTile({ group, staticData }: { group: GroupCard; staticData: StaticData | undefined }) {
  const faces = group.members.slice(0, FACES)

  return (
    <Link
      to="/$group"
      params={{ group: group.slug }}
      search={{ scope: SITE_SCOPE }}
      className="group/tile flex flex-wrap items-center justify-between gap-x-5 gap-y-4 rounded-[12px] bg-panel px-6 py-[22px] transition-colors hover:bg-panel-raised"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 className="truncate text-[22px] font-bold text-ink">{group.name}</h2>
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] font-medium text-ink-muted">
          <li className="tnum">
            {group.members.length} member{group.members.length === 1 ? '' : 's'}
          </li>
          {groupSignals(group).map((signal) => (
            <SignalItem key={signal.kind} signal={signal} />
          ))}
        </ul>
      </div>

      <div className="flex items-center gap-5">
        <div className="hidden items-center gap-1.5 sm:flex" aria-hidden>
          {faces.map((member) => {
            const src = profileIcon(staticData?.version ?? null, member.profileIconId)
            return src ? (
              <img
                key={member.slug}
                src={src}
                alt=""
                title={member.displayName}
                width={40}
                height={40}
                loading="lazy"
                className="size-10 rounded-[10px]"
              />
            ) : (
              <span key={member.slug} className="size-10 rounded-[10px] bg-line-strong" />
            )
          })}
        </div>
        <span className="flex h-10 items-center rounded-[8px] bg-accent px-4 text-[15px] font-bold text-on-accent">Open</span>
      </div>
    </Link>
  )
}

function SignalItem({ signal }: { signal: GroupSignal }) {
  if (signal.kind === 'live') {
    return (
      <li className="flex items-center gap-[7px]">
        <Gamepad2Icon className="size-[17px] text-accent" aria-hidden />
        {signal.text.replace(' now', '')}
      </li>
    )
  }
  return <li className="tnum">{signal.text}</li>
}
