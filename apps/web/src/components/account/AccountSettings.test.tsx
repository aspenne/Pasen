import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { PasswordCard, PlayerLink, playerRequestError } from '@/components/account/AccountSettings'
import { api, ApiError, type Session } from '@/lib/api'

const wrap = (node: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>)

afterEach(() => vi.restoreAllMocks())

const SESSION: Session = {
  authenticated: true,
  email: 'member@pasen.test',
  fullName: null,
  role: 'member',
  admin: false,
  memberSlug: null,
  memberName: null,
  requestedMemberSlug: null,
  requestedMemberName: null,
}

describe('PlayerLink', () => {
  it('shows a pending request and takes it back', async () => {
    const cancel = vi.spyOn(api, 'cancelPlayerRequest').mockResolvedValue(undefined)
    wrap(
      <PlayerLink
        session={{ ...SESSION, requestedMemberSlug: 'karbbone', requestedMemberName: 'Karbbone' }}
        group="arigafion"
      />
    )
    expect(screen.getByText('Karbbone')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(cancel).toHaveBeenCalled())
  })

  it('offers to pick a player when there is no link and no request', () => {
    vi.spyOn(api, 'group').mockReturnValue(new Promise(() => {}))
    wrap(<PlayerLink session={SESSION} group="arigafion" />)
    expect(screen.getByRole('combobox', { name: 'Which player you are' })).toBeTruthy()
    expect((screen.getByRole('button', { name: 'That’s me' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('playerRequestError', () => {
  it('tells a player taken by another account from one already linked', () => {
    expect(playerRequestError(new ApiError(409, '{"message":"Another account is already that player."}'))).toMatch(
      /Ask an admin/
    )
    expect(playerRequestError(new ApiError(409, '{"message":"Your account is already that player."}'))).toBe(
      'Your account is already that player.'
    )
  })
})

describe('PasswordCard', () => {
  it('sends the current and new password', async () => {
    const change = vi.spyOn(api, 'changePassword').mockResolvedValue(undefined)
    wrap(<PasswordCard />)
    fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'the-old-password' } })
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a-brand-new-password' } })
    fireEvent.change(screen.getByLabelText('New password, again'), { target: { value: 'a-brand-new-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Change the password' }))
    await waitFor(() => expect(change).toHaveBeenCalledWith('the-old-password', 'a-brand-new-password'))
  })

  it('holds the form while the two new passwords differ', () => {
    wrap(<PasswordCard />)
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'a-brand-new-password' } })
    fireEvent.change(screen.getByLabelText('New password, again'), { target: { value: 'something-else-entirely' } })
    expect(screen.getByText('The two do not match.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Change the password' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
