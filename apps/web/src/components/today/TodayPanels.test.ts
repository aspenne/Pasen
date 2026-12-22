import { describe, expect, it } from 'vitest'

import type { FeedMatch, FeedMember, GroupMember } from '@/lib/api'
import { bestGame, decaySoon } from '@/components/today/TodayPanels'

const member = (slug: string, win: boolean, kills: number, deaths: number, assists: number) =>
  ({ memberSlug: slug, displayName: slug, win, kills, deaths, assists }) as FeedMember

const match = (id: string, members: FeedMember[], remake = false) =>
  ({ matchId: id, remake, members }) as FeedMatch

describe('bestGame', () => {
  it('takes the best KDA among the games won', () => {
    const best = bestGame([
      match('a', [member('loser', false, 20, 0, 20)]),
      match('b', [member('winner', true, 5, 2, 5)]),
      match('c', [member('other', true, 2, 2, 2)]),
    ])
    expect(best?.member.memberSlug).toBe('winner')
  })

  it('falls back to every game on a day without a win, and never counts a remake', () => {
    const best = bestGame([
      match('a', [member('remade', false, 9, 0, 9)], true),
      match('b', [member('one', false, 3, 3, 3)]),
      match('c', [member('two', false, 6, 3, 3)]),
    ])
    expect(best?.member.memberSlug).toBe('two')
  })

  it('is nothing on an empty day', () => {
    expect(bestGame([])).toBeNull()
  })
})

describe('decaySoon', () => {
  const account = (slug: string, daysLeft: number | null, inactive = false) =>
    ({
      slug,
      ranks: [
        {
          queueType: 'RANKED_SOLO_5x5',
          decay: daysLeft === null ? null : { daysLeft, inactive, cap: 28, lpPerDay: 50, confident: true },
        },
      ],
    }) as unknown as GroupMember

  it('keeps the week ahead, nearest first, and one already decaying after them', () => {
    const members = [account('later', 20), account('week', 7), account('safe', null), account('gone', 12, true), account('soon', 1)]
    expect(decaySoon(members, 'ranked_solo').map(({ member, days }) => [member.slug, days])).toEqual([
      ['soon', 1],
      ['week', 7],
      ['gone', 0],
    ])
  })
})
