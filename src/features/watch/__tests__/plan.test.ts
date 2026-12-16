import {type VideoCardData} from '#/components/news/types'
import {
  engagement,
  isWatchable,
  planWatch,
  rankForReader,
  readerScore,
  SHELF_SHORTS,
  SHELF_VIDEOS,
  trendScore,
  type WatchReader,
} from '#/features/watch/plan'
import {relatedVideos} from '#/features/watch/related'
import {oneLine, type WatchVideo} from '#/features/watch/videos'

const NOW = Date.parse('2026-12-15T12:00:00Z')
const HOUR = 60 * 60 * 1000

function video(
  id: string,
  {
    did = 'did:plc:other',
    kind = 'video',
    hoursAgo = 1,
    likes = 0,
    reposts = 0,
    replies = 0,
    quotes = 0,
    language,
  }: Partial<{
    did: string
    kind: 'video' | 'short'
    hoursAgo: number
    likes: number
    reposts: number
    replies: number
    quotes: number
    language: string
  }> = {},
): WatchVideo {
  return {
    uri: `at://${did}/app.bsky.feed.post/${id}`,
    did,
    kind,
    source: 'upload',
    at: new Date(NOW - hoursAgo * HOUR).toISOString(),
    likes,
    reposts,
    replies,
    quotes,
    language,
    card: {key: id, title: id} as VideoCardData,
  }
}

const publications: Record<string, {country?: string; language?: string}> = {
  'did:plc:gb': {country: 'gb', language: 'en'},
  'did:plc:fr': {country: 'fr', language: 'fr'},
  'did:plc:us': {country: 'us', language: 'en'},
}

function reader(overrides: Partial<WatchReader> = {}): WatchReader {
  return {
    followed: new Set(),
    home: 'gb',
    places: [],
    languages: ['en'],
    publication: did => publications[did] ?? null,
    ...overrides,
  }
}

describe('engagement and trending', () => {
  it('counts shares and replies double', () => {
    expect(
      engagement(video('a', {likes: 1, reposts: 1, replies: 1, quotes: 1})),
    ).toBe(6)
  })

  it('favours recent engagement over older, larger engagement', () => {
    const recent = video('recent', {hoursAgo: 1, likes: 50})
    const older = video('older', {hoursAgo: 20, likes: 100})
    expect(trendScore(recent, NOW)).toBeGreaterThan(trendScore(older, NOW))
  })

  it('ignores videos older than a day', () => {
    expect(trendScore(video('old', {hoursAgo: 25, likes: 999}), NOW)).toBe(0)
  })
})

describe('readerScore', () => {
  it('lifts followed publications most, then home, then places, then language', () => {
    const r = reader({followed: new Set(['did:plc:us']), places: ['fr']})
    expect(readerScore(video('us', {did: 'did:plc:us'}), r)).toBe(4 + 1)
    expect(readerScore(video('gb', {did: 'did:plc:gb'}), r)).toBe(2 + 1)
    expect(readerScore(video('fr', {did: 'did:plc:fr'}), r)).toBe(1.5)
    expect(readerScore(video('x', {did: 'did:plc:unknown'}), r)).toBe(0)
  })

  it("prefers the post's own language to the publication's", () => {
    const r = reader({languages: ['fr']})
    expect(
      readerScore(video('a', {did: 'did:plc:gb', language: 'fr'}), r),
    ).toBe(2 + 1)
  })
})

describe('isWatchable', () => {
  it("goes by the post's language, else the publication's", () => {
    const r = reader({languages: ['en']})
    expect(
      isWatchable(video('a', {did: 'did:plc:fr', language: 'en'}), r),
    ).toBe(true)
    expect(
      isWatchable(video('b', {did: 'did:plc:gb', language: 'fr'}), r),
    ).toBe(false)
    expect(isWatchable(video('c', {did: 'did:plc:fr'}), r)).toBe(false)
  })

  it('keeps a video with no known language', () => {
    expect(isWatchable(video('a'), reader())).toBe(true)
  })

  it('keeps everything when the reader has no languages', () => {
    expect(
      isWatchable(video('a', {did: 'did:plc:fr'}), reader({languages: []})),
    ).toBe(true)
  })

  it('never shows a video from a publication the reader unticked', () => {
    const r = reader({languages: ['en'], excluded: new Set(['did:plc:gb'])})
    expect(
      isWatchable(video('a', {did: 'did:plc:gb', language: 'en'}), r),
    ).toBe(false)
    expect(
      isWatchable(video('b', {did: 'did:plc:fr', language: 'en'}), r),
    ).toBe(true)
  })
})

describe('rankForReader', () => {
  it("puts the reader's choices first and the newest first among equals", () => {
    const ranked = rankForReader(
      [
        video('old-other', {hoursAgo: 30}),
        video('new-other', {hoursAgo: 2}),
        video('home', {did: 'did:plc:gb', hoursAgo: 40}),
      ],
      reader(),
      NOW,
    )
    expect(ranked.map(v => v.card.key)).toEqual([
      'home',
      'new-other',
      'old-other',
    ])
  })

  it('leaves out videos older than a week', () => {
    expect(
      rankForReader([video('stale', {hoursAgo: 24 * 8})], reader(), NOW),
    ).toEqual([])
  })
})

describe('planWatch', () => {
  it('leads with the top ranked landscape video, never a short', () => {
    const plan = planWatch(
      [
        video('short', {kind: 'short', did: 'did:plc:gb', likes: 500}),
        video('landscape', {did: 'did:plc:gb'}),
      ],
      reader(),
      NOW,
    )
    expect(plan.lead?.card.key).toBe('landscape')
    expect(plan.ranked.map(v => v.card.key)).toEqual(['landscape'])
  })

  it('shows each video once, in the first shelf that wants it', () => {
    const items = [
      video('lead', {did: 'did:plc:gb', likes: 100}),
      video('trend', {did: 'did:plc:us', likes: 40, hoursAgo: 2}),
      video('mine', {did: 'did:plc:fr', hoursAgo: 3}),
      video('quiet', {hoursAgo: 50}),
      video('clip', {kind: 'short', hoursAgo: 4}),
    ]
    const plan = planWatch(
      items,
      reader({
        followed: new Set(['did:plc:fr', 'did:plc:gb']),
        languages: ['en', 'fr'],
      }),
      NOW,
    )
    const shown = [
      plan.lead!.card.key,
      ...plan.shelves.flatMap(s => s.videos.map(v => v.card.key)),
    ]
    expect(new Set(shown).size).toBe(shown.length)
    expect(plan.shelves.map(s => s.id)).toEqual([
      'trending',
      'publications',
      'shorts',
      'latest',
    ])
    expect(plan.shelves[0].videos.map(v => v.card.key)).toEqual(['trend'])
    expect(plan.shelves[1].videos.map(v => v.card.key)).toEqual(['mine'])
    expect(plan.shelves[2].videos.map(v => v.card.key)).toEqual(['clip'])
    expect(plan.shelves[3].videos.map(v => v.card.key)).toEqual(['quiet'])
  })

  it("keeps a shelf's whole list for its See all page", () => {
    const plan = planWatch(
      [
        video('a', {did: 'did:plc:gb', hoursAgo: 1}),
        video('b', {did: 'did:plc:gb', hoursAgo: 2}),
      ],
      reader({followed: new Set(['did:plc:gb'])}),
      NOW,
    )
    const publicationsShelf = plan.shelves.find(s => s.id === 'publications')
    expect(publicationsShelf?.videos.map(v => v.card.key)).toEqual(['b'])
    expect(publicationsShelf?.all.map(v => v.card.key)).toEqual(['a', 'b'])
  })

  it('shows videos from the reader’s places', () => {
    const plan = planWatch(
      [
        video('lead', {did: 'did:plc:us', likes: 200}),
        video('paris', {did: 'did:plc:fr', hoursAgo: 30}),
      ],
      reader({home: 'fr', languages: ['fr']}),
      NOW,
    )
    expect(plan.lead?.card.key).toBe('paris')
    const plan2 = planWatch(
      [
        video('lead', {did: 'did:plc:gb', likes: 200}),
        video('paris', {did: 'did:plc:fr', hoursAgo: 30}),
      ],
      reader({places: ['fr'], languages: ['en', 'fr']}),
      NOW,
    )
    expect(plan2.shelves.find(s => s.id === 'place')?.videos).toHaveLength(1)
  })

  it('leaves out videos in languages the reader does not read', () => {
    const plan = planWatch(
      [
        video('english', {did: 'did:plc:gb'}),
        video('french', {did: 'did:plc:fr', likes: 500}),
        video('tagged', {did: 'did:plc:gb', language: 'de', likes: 500}),
        video('unknown', {hoursAgo: 2}),
        video('short', {did: 'did:plc:fr', kind: 'short'}),
      ],
      reader({followed: new Set(['did:plc:fr'])}),
      NOW,
    )
    const shown = [
      plan.lead?.card.key,
      ...plan.shelves.flatMap(s => s.all.map(v => v.card.key)),
    ]
    expect(shown).toContain('english')
    expect(shown).toContain('unknown')
    expect(shown).not.toContain('french')
    expect(shown).not.toContain('tagged')
    expect(shown).not.toContain('short')
  })

  it('caps shelves', () => {
    const many = Array.from({length: 30}, (_, i) =>
      video(`v${i}`, {hoursAgo: 30 + i}),
    )
    const shorts = Array.from({length: 30}, (_, i) =>
      video(`s${i}`, {kind: 'short', hoursAgo: 30 + i}),
    )
    const plan = planWatch([...many, ...shorts], reader(), NOW)
    for (const shelf of plan.shelves) {
      expect(shelf.videos.length).toBeLessThanOrEqual(
        shelf.id === 'shorts' ? SHELF_SHORTS : SHELF_VIDEOS,
      )
    }
  })

  it('suggests following publications only when the reader follows none', () => {
    expect(planWatch([], reader(), NOW).suggestFollows).toBe(true)
    expect(
      planWatch([], reader({followed: new Set(['did:plc:gb'])}), NOW)
        .suggestFollows,
    ).toBe(false)
  })

  it('drops empty shelves', () => {
    expect(planWatch([], reader(), NOW)).toMatchObject({
      lead: null,
      shelves: [],
    })
  })
})

describe('relatedVideos', () => {
  it('starts with the same publication, skips the current video and shorts', () => {
    const current = video('now', {did: 'did:plc:gb'})
    const pool = [
      video('other', {did: 'did:plc:us'}),
      video('short', {did: 'did:plc:gb', kind: 'short'}),
      current,
      video('same', {did: 'did:plc:gb'}),
      video('other', {did: 'did:plc:us'}),
    ]
    expect(relatedVideos(pool, current, 5).map(v => v.card.key)).toEqual([
      'same',
      'other',
    ])
  })

  it('stops at the limit', () => {
    const pool = Array.from({length: 10}, (_, i) => video(`v${i}`))
    expect(relatedVideos(pool, undefined, 3)).toHaveLength(3)
  })
})

describe('oneLine', () => {
  it('sets a kicker line apart from the headline', () => {
    expect(oneLine('Now streaming\n\nFilmed at night')).toBe(
      'Now streaming – Filmed at night',
    )
  })

  it('runs sentences on', () => {
    expect(oneLine('First.\nSecond  line')).toBe('First. Second line')
  })
})
