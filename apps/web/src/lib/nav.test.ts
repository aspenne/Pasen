import { describe, expect, it } from 'vitest'

import { SECTIONS, roleLabel, sectionOf } from '@/lib/nav'

describe('SECTIONS', () => {
  it('is the five places of a group', () => {
    expect(SECTIONS.map((section) => section.label)).toEqual(['Today', 'Players', 'Stats', 'Customs', 'LAN'])
  })
})

describe('sectionOf', () => {
  it('reads the section from the path', () => {
    expect(sectionOf('/arigafion', 'arigafion')).toBe('today')
    expect(sectionOf('/arigafion/', 'arigafion')).toBe('today')
    expect(sectionOf('/arigafion/players/noah', 'arigafion')).toBe('players')
    expect(sectionOf('/arigafion/stats', 'arigafion')).toBe('stats')
    expect(sectionOf('/arigafion/customs/12', 'arigafion')).toBe('customs')
    expect(sectionOf('/arigafion/lan/teams', 'arigafion')).toBe('lan')
  })

  it('files the older pages under their new section', () => {
    expect(sectionOf('/arigafion/roulette', 'arigafion')).toBe('customs')
    expect(sectionOf('/arigafion/draft', 'arigafion')).toBe('customs')
    expect(sectionOf('/arigafion/insalan/teams', 'arigafion')).toBe('lan')
  })
})

describe('roleLabel', () => {
  it('names the role', () => {
    expect(roleLabel({ admin: true, role: 'admin' })).toBe('Admin')
    expect(roleLabel({ admin: false, role: 'member' })).toBe('Member')
  })
})
