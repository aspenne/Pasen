import { Link } from '@tanstack/react-router'
import { SITE_SCOPE } from '@pasen/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'

import { MIN_PASSWORD } from '@/components/account/AccountForms'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, ApiError, type Session } from '@/lib/api'

/** What a 409 from a player request means, for the toast. */
export function playerRequestError(error: unknown): string {
  if (error instanceof ApiError && error.status === 409) {
    return error.message.includes('Another account')
      ? 'Another account is already that player. Ask an admin.'
      : 'Your account is already that player.'
  }
  return 'That did not go through.'
}

/**
 * Which player this account is. Linked: a link to the profile. Not linked: a
 * request an admin accepts, since anyone can open an account and say they are
 * anyone.
 */
export function PlayerLink({ session, group }: { session: Session; group: string }) {
  const queryClient = useQueryClient()
  const [choice, setChoice] = useState('')
  const players = useQuery({
    queryKey: ['group', group, SITE_SCOPE],
    queryFn: () => api.group(group, { scope: SITE_SCOPE }),
    enabled: !session.memberSlug,
  })

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['session'] })
  const request = useMutation({
    mutationFn: (slug: string) => api.requestPlayer(slug),
    onSuccess: (sent) => {
      refresh()
      toast.success(`Asked to be ${sent.requestedMemberName}. An admin will confirm.`)
    },
    onError: (error) => toast.error(playerRequestError(error)),
  })
  const cancel = useMutation({ mutationFn: api.cancelPlayerRequest, onSuccess: refresh })

  if (session.memberSlug) {
    return (
      <Link
        to="/$group/players/$member"
        params={{ group, member: session.memberSlug }}
        search={{ scope: SITE_SCOPE }}
        className="font-semibold text-link hover:text-ink"
      >
        {session.memberName ?? session.memberSlug}
      </Link>
    )
  }

  if (session.requestedMemberSlug) {
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-ink-muted">
          Asked to be <span className="text-ink">{session.requestedMemberName}</span>, waiting for an admin.
        </span>
        <Button variant="ghost" size="sm" className="h-6 px-2" onClick={() => cancel.mutate()} disabled={cancel.isPending}>
          Cancel
        </Button>
      </span>
    )
  }

  const members = [...(players.data?.members ?? [])].sort((a, b) => a.displayName.localeCompare(b.displayName))

  return (
    <span className="flex flex-wrap items-center gap-2">
      <Select value={choice} onValueChange={setChoice}>
        <SelectTrigger size="sm" className="w-40" aria-label="Which player you are">
          <SelectValue placeholder={players.isPending ? 'Loading…' : 'Pick your player'} />
        </SelectTrigger>
        <SelectContent>
          {members.map((member) => (
            <SelectItem key={member.slug} value={member.slug}>
              {member.displayName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button size="sm" disabled={!choice || request.isPending} onClick={() => request.mutate(choice)}>
        That’s me
      </Button>
    </span>
  )
}

/** Changes the password; the current one is asked for first. */
export function PasswordCard() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')

  const change = useMutation({
    mutationFn: () => api.changePassword(current, next),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setConfirm('')
      toast.success('Password changed.')
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiError && error.status === 400
          ? 'The current password is wrong.'
          : 'That did not go through.'
      ),
  })

  const mismatch = confirm.length > 0 && confirm !== next

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Password</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            if (!mismatch) change.mutate()
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current password</Label>
            <Input
              id="current-password"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              minLength={MIN_PASSWORD}
              required
            />
            <CardDescription className="text-[13px]">At least {MIN_PASSWORD} characters.</CardDescription>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">New password, again</Label>
            <Input
              id="confirm-password"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              aria-invalid={mismatch}
              required
            />
            {mismatch && <p className="text-[13px] font-medium text-loss">The two do not match.</p>}
          </div>

          <Button type="submit" className="self-start" disabled={change.isPending || mismatch}>
            {change.isPending ? 'Saving…' : 'Change the password'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
