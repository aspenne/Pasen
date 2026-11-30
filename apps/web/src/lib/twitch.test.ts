import { describe, expect, it } from 'vitest'

import { parseTwitchLogin, twitchUrl } from '@/lib/twitch'

describe('parseTwitchLogin', () => {
  it('takes a bare login, lowercased', () => {
    expect(parseTwitchLogin('Patate_TV')).toBe('patate_tv')
  })

  it('takes a pasted channel address, with or without the scheme, www or a trailing path', () => {
    expect(parseTwitchLogin('https://www.twitch.tv/Patate_TV')).toBe('patate_tv')
    expect(parseTwitchLogin('twitch.tv/patate_tv/')).toBe('patate_tv')
    expect(parseTwitchLogin('https://twitch.tv/patate_tv?sr=a')).toBe('patate_tv')
  })

  it('takes a handle with its @', () => {
    expect(parseTwitchLogin(' @patate_tv ')).toBe('patate_tv')
  })

  it('refuses what cannot be a login', () => {
    expect(parseTwitchLogin('')).toBeNull()
    expect(parseTwitchLogin('abc')).toBeNull()
    expect(parseTwitchLogin('has space')).toBeNull()
    expect(parseTwitchLogin('https://youtube.com/patate')).toBeNull()
    expect(parseTwitchLogin('a'.repeat(26))).toBeNull()
  })
})

describe('twitchUrl', () => {
  it('always points at twitch.tv', () => {
    expect(twitchUrl('patate_tv')).toBe('https://www.twitch.tv/patate_tv')
  })
})
