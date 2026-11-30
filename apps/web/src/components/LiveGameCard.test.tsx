import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

import { LiveGameCard } from '@/components/LiveGameCard'
import type { LiveGame, LiveParticipant } from '@/lib/api'

// The anchor keeps the destination the card asked for, which is what is under test.
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    className,
    params,
  }: {
    children: ReactNode
    className?: string
    params: { group: string; member: string }
  }) => (
    <a href={`/${params.group}/players/${params.member}`} className={className}>
      {children}
    </a>
  ),
}))

const participant = (over: Partial<LiveParticipant>): LiveParticipant => ({
  puuid: 'p',
  teamId: 100,
  championId: 1,
  spell1Id: 4,
  spell2Id: 7,
  riotId: 'x#EUW',
  tracked: false,
  memberSlug: null,
  displayName: null,
  rank: null,
  ...over,
})

const game: LiveGame = {
  gameId: 1,
  platform: 'euw1',
  queueId: 420,
  gameMode: 'CLASSIC',
  startedAt: new Date().toISOString(),
  lengthSeconds: 60,
  participants: [
    participant({ puuid: 'a', tracked: true, memberSlug: 'patate', displayName: 'Patate' }),
    participant({ puuid: 'b', tracked: true, memberSlug: 'noah', displayName: 'Noah', teamId: 200 }),
    participant({ puuid: 'c', teamId: 200, riotId: 'Stranger#EUW' }),
  ],
}

const render_ = (destination?: { group: string; scope: 'all'; exceptSlug?: string }) =>
  render(<LiveGameCard game={game} queueLabel="5v5 Ranked Solo games" destination={destination} />)

describe('LiveGameCard', () => {
  it("links each tracked player's name to their page", () => {
    render_({ group: 'arigafion', scope: 'all' })

    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).toContain('/arigafion/players/patate')
    expect(hrefs).toContain('/arigafion/players/noah')
  })

  it('links nobody the group does not track', () => {
    render_({ group: 'arigafion', scope: 'all' })

    expect(screen.getAllByRole('link').every((link) => !link.getAttribute('href')?.includes('stranger'))).toBe(true)
    expect(screen.queryByRole('link', { name: /Stranger/ })).toBeNull()
  })

  it('gives the page you are on no link to itself', () => {
    render_({ group: 'arigafion', scope: 'all', exceptSlug: 'patate' })

    const hrefs = screen.getAllByRole('link').map((link) => link.getAttribute('href'))
    expect(hrefs).not.toContain('/arigafion/players/patate')
    expect(hrefs).toContain('/arigafion/players/noah')
  })

  it('shows plain names when it is given nowhere to lead', () => {
    render_()

    expect(screen.queryAllByRole('link')).toHaveLength(0)
    expect(screen.getAllByText('Patate').length).toBeGreaterThan(0)
  })

  it('keeps the toggle a button with no link inside it', () => {
    const { container } = render_({ group: 'arigafion', scope: 'all' })

    expect(container.querySelectorAll('button a')).toHaveLength(0)
  })
})
