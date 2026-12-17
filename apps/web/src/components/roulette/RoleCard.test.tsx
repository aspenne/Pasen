import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

import { RoleCard } from '@/components/roulette/RoleCard'
import type { RouletteCard } from '@/lib/api'
import { ROLES } from '@/lib/roulette'

const card: RouletteCard = {
  slug: 'noah',
  displayName: 'Nøah',
  tag: 'SHEN',
  tier: 'MASTER',
  rank: 'I',
  leaguePoints: 1646,
  winRate: 55.2,
  games: 736,
  championId: 98,
  championName: 'Shen',
}

describe('RoleCard', () => {
  it("shows a member's profile and their role once revealed", () => {
    const { container } = render(
      <RoleCard side="blue" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={ROLES[1]} revealed drawn />
    )
    expect(screen.getByText('Jungle')).toBeTruthy()
    expect(screen.getByText('Master 1646 LP')).toBeTruthy()
    expect(screen.getByText('55.2% of 736 games won')).toBeTruthy()
    // The art is their most played champion, Shen.
    expect(container.querySelector('img[src*="/champion/98/"]')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Jungle' })).toBeTruthy()
  })

  it('keeps the role hidden from assistive tech until revealed', () => {
    render(<RoleCard side="red" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={ROLES[1]} revealed={false} />)
    expect(screen.getByLabelText('Nøah, role not revealed yet')).toBeTruthy()
  })

  it('gives a guest a plain card with their lobby name', () => {
    render(<RoleCard side="blue" seat={{ puuid: 'x', name: 'Guest#EUW', bot: false }} role={ROLES[0]} revealed />)
    expect(screen.getAllByText('Guest').length).toBeGreaterThan(0)
    expect(screen.getByText('Not on Pasen')).toBeTruthy()
  })

  it('says when nobody drew a lane', () => {
    render(<RoleCard side="red" seat={null} role={ROLES[4]} revealed />)
    expect(screen.getByText('No player')).toBeTruthy()
  })

  it("names a bot after its champion, with the champion's art", () => {
    const staticData = { version: '16.20.1', champions: { '103': { slug: 'Ahri', name: 'Ahri', title: '', tags: [] } } } as never
    const { container } = render(
      <RoleCard side="red" seat={{ puuid: null, name: 'Bot', bot: true, championId: 103 }} role={ROLES[2]} revealed staticData={staticData} />
    )
    expect(screen.getAllByText('Ahri bot').length).toBeGreaterThan(0)
    expect(container.querySelector('img[src*="/champion/103/"]')).toBeTruthy()
  })

  it('hides the name on the back once roles are drawn, so the layout gives nothing away', () => {
    const { container } = render(
      <RoleCard side="blue" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={ROLES[1]} revealed={false} drawn />
    )
    const back = container.querySelector('.roulette-face:not(.roulette-front)')!
    expect(back.textContent).not.toContain('Nøah')
    expect(screen.getByLabelText('Hidden card')).toBeTruthy()
  })

  it('keeps an empty lane face down until its turn, so the missing lane is not given away', () => {
    const { container } = render(<RoleCard side="red" seat={null} role={ROLES[4]} revealed={false} drawn />)
    const back = container.querySelector('.roulette-face:not(.roulette-front)')!
    expect(back.textContent).toBe('?')
    expect(back.querySelector('img')).toBeNull()
    expect(screen.getByLabelText('Hidden card')).toBeTruthy()
  })

  it('shows the rank on the back before the draw, and nothing once roles are dealt', () => {
    const before = render(<RoleCard side="blue" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={null} revealed={false} />)
    const back = before.container.querySelector('.roulette-face:not(.roulette-front)')!
    expect(back.textContent).toContain('Master 1646 LP')
    before.unmount()

    const after = render(
      <RoleCard side="blue" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={ROLES[0]} revealed={false} drawn />
    )
    expect(after.container.querySelector('.roulette-face:not(.roulette-front)')!.textContent).not.toContain('LP')
  })

  it('shows the LP gap with the lane opponent once both are face up', () => {
    render(<RoleCard side="blue" seat={{ puuid: 'p', name: 'Nøah#SHEN', bot: false }} card={card} role={ROLES[0]} revealed drawn gap={635} />)
    expect(screen.getByText('+635 LP')).toBeTruthy()
    expect(screen.getByLabelText('635 LP above the lane opponent')).toBeTruthy()
  })
})
