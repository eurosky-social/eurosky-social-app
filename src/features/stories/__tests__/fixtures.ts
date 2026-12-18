import {
  type DutchArticle,
  type DutchEvent,
  type DutchThread,
} from '#/features/news/dutch/types'

export function article(overrides: Partial<DutchArticle> = {}): DutchArticle {
  return {
    uri: 'https://example.com/a',
    title: 'A headline',
    summary: null,
    imageUrl: null,
    publishedAt: '2026-12-09T08:00:00Z',
    outlet: {slug: 'example', did: null, name: 'Example', country: 'gb'},
    siteUrl: null,
    province: null,
    lang: 'en',
    labels: [],
    ...overrides,
  }
}

export function event(overrides: Partial<DutchEvent> = {}): DutchEvent {
  return {
    key: 'e00000000001',
    day: '2026-12-09',
    lead: article(),
    articles: [],
    ...overrides,
  }
}

export function story(overrides: Partial<DutchThread> = {}): DutchThread {
  return {
    id: 1,
    key: 'a00000000001',
    scope: 'all',
    kind: 'story',
    headline: 'A headline',
    theme: null,
    counts: {events: 1, posts: 0, articles: 2, outlets: 2},
    provinces: {},
    countries: ['gb'],
    languages: ['en'],
    firstSeen: '2026-12-08T08:00:00Z',
    lastSeen: '2026-12-09T08:00:00Z',
    lead: article(),
    events: [event()],
    ...overrides,
  }
}
