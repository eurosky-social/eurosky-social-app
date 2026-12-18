import {importanceScore, rankByImportance} from '../score'
import {story} from './fixtures'

const NOW = Date.parse('2026-12-09T12:00:00Z')
const hoursAgo = (hours: number) =>
  new Date(NOW - hours * 60 * 60 * 1000).toISOString()

describe('importanceScore', () => {
  it('is outlets × log₂(2 + posts) for a story updated just now', () => {
    expect(
      importanceScore(
        {
          counts: {events: 1, articles: 9, outlets: 10, posts: 6},
          lastSeen: hoursAgo(0),
        },
        NOW,
      ),
    ).toBeCloseTo(10 * 3)
  })

  it('counts a story with no posts by its coverage alone', () => {
    expect(
      importanceScore(
        {
          counts: {events: 1, articles: 9, outlets: 7, posts: 0},
          lastSeen: hoursAgo(0),
        },
        NOW,
      ),
    ).toBeCloseTo(7)
  })

  it('halves every 24 hours since the latest article', () => {
    const fresh = story({lastSeen: hoursAgo(0)})
    expect(importanceScore(story({lastSeen: hoursAgo(24)}), NOW)).toBeCloseTo(
      importanceScore(fresh, NOW) / 2,
    )
    expect(importanceScore(story({lastSeen: hoursAgo(48)}), NOW)).toBeCloseTo(
      importanceScore(fresh, NOW) / 4,
    )
    expect(importanceScore(story({lastSeen: hoursAgo(12)}), NOW)).toBeCloseTo(
      importanceScore(fresh, NOW) / Math.SQRT2,
    )
  })

  it('treats a latest article in the future as now', () => {
    expect(importanceScore(story({lastSeen: hoursAgo(-3)}), NOW)).toBeCloseTo(
      importanceScore(story({lastSeen: hoursAgo(0)}), NOW),
    )
  })

  it('scores a story with no latest article as 0', () => {
    expect(importanceScore(story({lastSeen: null}), NOW)).toBe(0)
    expect(importanceScore(story({lastSeen: 'not a date'}), NOW)).toBe(0)
  })
})

describe('rankByImportance', () => {
  it('puts fresh conversation ahead of stale coverage', () => {
    const stale = story({
      key: 'stale',
      counts: {events: 3, articles: 90, outlets: 40, posts: 10},
      lastSeen: hoursAgo(96),
    })
    const fresh = story({
      key: 'fresh',
      counts: {events: 1, articles: 20, outlets: 12, posts: 200},
      lastSeen: hoursAgo(1),
    })
    expect(rankByImportance([stale, fresh], NOW).map(s => s.key)).toEqual([
      'fresh',
      'stale',
    ])
  })

  it('keeps the service order for equal scores', () => {
    const stories = ['a', 'b', 'c'].map(key => story({key}))
    expect(rankByImportance(stories, NOW).map(s => s.key)).toEqual([
      'a',
      'b',
      'c',
    ])
  })
})
