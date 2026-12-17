import { Link, createFileRoute } from '@tanstack/react-router'
import { SITE_SCOPE } from '@pasen/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { AccountForms } from '@/components/account/AccountForms'
import { ArrowLeftIcon } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { api, type Session } from '@/lib/api'

export const Route = createFileRoute('/account')({ component: Account })

const DEFAULT_GROUP = import.meta.env.VITE_DEFAULT_GROUP ?? 'arigafion'

/** Where anyone signs in or opens an account, and sees what it can do. */
function Account() {
  const session = useQuery({ queryKey: ['session'], queryFn: api.session })

  return (
    <div className="min-h-screen bg-ground text-ink">
      <div className="mx-auto flex max-w-[1120px] flex-col px-5 py-7 sm:px-8">
        <header className="flex items-center justify-between gap-4">
          <Link to="/" className="text-[28px] font-bold text-ink">
            Pasen
          </Link>
          <Link
            to="/$group"
            params={{ group: DEFAULT_GROUP }}
            search={{ scope: SITE_SCOPE }}
            className="flex h-10 items-center gap-2 text-[15px] font-medium text-ink-muted transition-colors hover:text-ink"
          >
            <ArrowLeftIcon className="size-[17px]" aria-hidden />
            Back to the site
          </Link>
        </header>

        <main className="flex justify-center py-16 sm:py-[88px]">
          {session.isPending ? (
            <Skeleton className="h-[360px] w-full max-w-[440px] rounded-[12px]" />
          ) : session.data?.authenticated ? (
            <YourAccount session={session.data} />
          ) : (
            <AccountForms />
          )}
        </main>
      </div>
    </div>
  )
}

function YourAccount({ session }: { session: Session }) {
  const queryClient = useQueryClient()
  const signOut = useMutation({
    mutationFn: api.signOut,
    onSuccess: () => queryClient.invalidateQueries(),
  })

  return (
    <section className="flex w-full max-w-[440px] flex-col gap-5 rounded-[12px] bg-panel p-7">
      <h1 className="text-[26px] font-bold text-ink">{session.fullName ?? 'Your account'}</h1>
      <dl className="divide-y divide-line">
        <div className="flex h-12 items-center justify-between gap-4">
          <dt className="text-[15px] font-medium text-ink-muted">Email</dt>
          <dd className="truncate text-[15px] font-semibold text-ink">{session.email}</dd>
        </div>
        <div className="flex h-12 items-center justify-between gap-4">
          <dt className="text-[15px] font-medium text-ink-muted">Role</dt>
          <dd className="text-[15px] font-semibold text-ink">{session.admin ? 'Admin' : 'Member'}</dd>
        </div>
        <div className="flex min-h-12 items-center justify-between gap-4 py-2">
          <dt className="text-[15px] font-medium text-ink-muted">Player</dt>
          <dd className="text-right text-[15px]">
            {session.memberSlug ? (
              <Link
                to="/$group/players/$member"
                params={{ group: DEFAULT_GROUP, member: session.memberSlug }}
                search={{ scope: SITE_SCOPE }}
                className="font-semibold text-link hover:text-ink"
              >
                {session.memberName ?? session.memberSlug}
              </Link>
            ) : (
              <span className="font-medium text-ink-muted">Not linked yet: an admin links your account to your player.</span>
            )}
          </dd>
        </div>
      </dl>
      <div className="flex gap-2.5">
        {session.admin && (
          <Link
            to="/admin"
            className="flex h-10 items-center rounded-[8px] bg-accent px-4 text-[15px] font-bold text-on-accent hover:opacity-90"
          >
            Open the admin
          </Link>
        )}
        <button
          type="button"
          onClick={() => signOut.mutate()}
          className="flex h-10 items-center rounded-[8px] bg-panel-raised px-4 text-[15px] font-semibold text-ink hover:bg-line-strong"
        >
          Sign out
        </button>
      </div>
    </section>
  )
}
