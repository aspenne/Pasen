import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

import { InsalanImport } from '@/components/admin/InsalanImport'
import { api } from '@/lib/api'

function renderIt() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <InsalanImport />
    </QueryClientProvider>
  )
  return {
    paste: (value: string) => fireEvent.change(screen.getByLabelText('Team list'), { target: { value } }),
    submit: () => fireEvent.click(screen.getByRole('button', { name: 'Import' })),
  }
}

afterEach(() => vi.restoreAllMocks())

describe('InsalanImport', () => {
  it('sends the pasted list and says what changed', async () => {
    const send = vi
      .spyOn(api, 'importInsalanTeams')
      .mockResolvedValue({ teams: 21, validated: 14, players: 75, added: 6, removed: 1, ranksQueued: true })
    const { paste, submit } = renderIt()
    paste('{"id":19,"teams":[]}')
    submit()
    await waitFor(() => expect(send).toHaveBeenCalledWith({ id: 19, teams: [] }))
    expect(await screen.findByText(/21 teams, 14 validated/)).toBeTruthy()
  })

  it('stops a paste that is not the whole document before sending it', () => {
    const send = vi.spyOn(api, 'importInsalanTeams')
    const { paste, submit } = renderIt()
    paste('{"id":19,"teams":[')
    submit()
    expect(screen.getByRole('alert').textContent).toMatch(/not complete/)
    expect(send).not.toHaveBeenCalled()
  })
})
