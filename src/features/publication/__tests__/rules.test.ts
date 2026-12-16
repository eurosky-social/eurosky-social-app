import {describe, expect, it} from '@jest/globals'

import {type DutchOutletArticle} from '#/features/news/dutch/types'
import {type Publisher} from '#/features/publishers/registry'
import {
  moreLikeThem,
  onlyHere,
  type OutletThread,
  planPublicationPage,
  publicationTopics,
  roundCount,
  weeklyArticles,
} from '../rules'

const NOW = Date.parse('2026-12-16T12:00:00Z')
const HOUR = 60 * 60 * 1000

function article(
  uri: string,
  hoursAgo: number,
  thread: string | null = null,
): DutchOutletArticle {
  return {
    uri,
    title: uri,
    summary: null,
    imageUrl: null,
    publishedAt: new Date(NOW - hoursAgo * HOUR).toISOString(),
    outlet: null,
    siteUrl: null,
    province: null,
    lang: 'de',
    labels: [],
    thread: thread ? {key: thread, scope: 'all'} : null,
  }
}

function thread(key: string, outlets: number, articles: number): OutletThread {
  return {key, theme: 'politics', headline: key, counts: {outlets, articles}}
}

describe('onlyHere', () => {
  it('keeps articles at least 6 hours old that no other publication covers', () => {
    const items = onlyHere({
      articles: [
        article('fresh', 2),
        article('single', 8),
        article('shared', 9, 'shared-story'),
        article('old', 24 * 8),
      ],
      threads: [thread('shared-story', 3, 5)],
      threadsComplete: true,
      now: NOW,
    })
    expect(items).toEqual([{type: 'article', article: article('single', 8)}])
  })

  it('puts their own stories of several articles first, in list order', () => {
    const items = onlyHere({
      articles: [
        article('a', 7, 'small'),
        article('b', 10),
        article('c', 12, 'big'),
        article('d', 14, 'big'),
        article('e', 20, 'small'),
      ],
      threads: [thread('big', 1, 2), thread('small', 1, 2)],
      threadsComplete: true,
      now: NOW,
    })
    expect(
      items.map(item =>
        item.type === 'story' ? `story:${item.key}` : item.article.uri,
      ),
    ).toEqual(['story:big', 'story:small', 'b'])
  })

  it('leaves out articles in stories the list did not reach when cut short', () => {
    const articles = [article('a', 8, 'unlisted')]
    expect(
      onlyHere({articles, threads: [], threadsComplete: false, now: NOW}),
    ).toEqual([])
    expect(
      onlyHere({articles, threads: [], threadsComplete: true, now: NOW}),
    ).toHaveLength(1)
  })
})

describe('planPublicationPage', () => {
  const story = (key: string) => ({key})

  it('shows each story and article once, in the first section it fits', () => {
    const plan = planPublicationPage({
      coveringNow: [story('s1'), story('s2'), story('s3')],
      onlyHere: [
        {type: 'article', article: article('x', 8)},
        {type: 'article', article: article('y', 9)},
        {type: 'article', article: article('z', 10)},
      ],
      latest: [
        article('in-s1', 1, 's1'),
        article('x', 8),
        article('new', 2, 's9'),
      ],
      mostDiscussed: [story('s1'), story('s9'), story('s7')],
    })
    expect(plan.coveringNow.map(s => s.key)).toEqual(['s1', 's2', 's3'])
    expect(plan.latest.map(a => a.uri)).toEqual(['new'])
    /* s1 and s9 were shown above, leaving one: too few for a section. */
    expect(plan.mostDiscussed).toEqual([])
  })

  it('leaves out sections with fewer than three items, but never Latest', () => {
    const plan = planPublicationPage({
      coveringNow: [story('s1'), story('s2')],
      onlyHere: [],
      latest: [article('a', 1)],
      mostDiscussed: [story('d1'), story('d2'), story('d3'), story('d4')],
    })
    expect(plan.coveringNow).toEqual([])
    expect(plan.latest).toHaveLength(1)
    expect(plan.mostDiscussed.map(s => s.key)).toEqual(['d1', 'd2', 'd3', 'd4'])
  })

  it('caps each section', () => {
    const many = Array.from({length: 12}, (_, i) => story(`s${i}`))
    const plan = planPublicationPage({
      coveringNow: many,
      onlyHere: [],
      latest: Array.from({length: 15}, (_, i) => article(`a${i}`, i)),
      mostDiscussed: [],
    })
    expect(plan.coveringNow).toHaveLength(7)
    expect(plan.latest).toHaveLength(10)
  })
})

describe('weeklyArticles and roundCount', () => {
  it('counts the last 7 days and says when there are more', () => {
    const articles = [article('a', 1), article('b', 100), article('c', 200)]
    expect(weeklyArticles({articles, complete: true, now: NOW})).toEqual({
      count: 2,
      atLeast: false,
    })
    expect(weeklyArticles({articles, complete: false, now: NOW}).atLeast).toBe(
      true,
    )
  })

  it('rounds like a person would', () => {
    expect(roundCount(7)).toBe(7)
    expect(roundCount(43)).toBe(45)
    expect(roundCount(248)).toBe(250)
    expect(roundCount(1234)).toBe(1250)
  })
})

describe('publicationTopics', () => {
  it('sorts by stories and drops empty topics', () => {
    expect(publicationTopics({sport: 2, politics: 9, culture: 0})).toEqual([
      {slug: 'politics', stories: 9},
      {slug: 'sport', stories: 2},
    ])
  })
})

describe('moreLikeThem', () => {
  const pub = (
    id: string,
    country: string,
    language: string,
    kind: string,
    themes: Record<string, number> = {},
  ): Publisher => ({
    id,
    name: id,
    domain: `${id}.example`,
    did: `did:plc:${id}`,
    country,
    language,
    kind,
    themes,
  })

  it('orders by country, then kind, then topics in common', () => {
    const target = pub('stz', 'de', 'de', 'regional', {politics: 5, sport: 3})
    const result = moreLikeThem({
      publication: target,
      publishers: [
        target,
        pub('topics', 'fr', 'fr', 'national', {politics: 1, sport: 1}),
        pub('kind', 'at', 'de', 'regional', {politics: 2}),
        pub('country', 'de', 'de', 'national', {sport: 4}),
        pub('unread', 'de', 'pl', 'regional', {politics: 9}),
        pub('nothing', 'es', 'es', 'national', {weather: 3}),
      ],
      readable: language => language !== 'pl',
      kindOf: p => p.kind ?? '',
    })
    expect(result.map(p => p.id)).toEqual(['country', 'kind', 'topics'])
  })

  it('leaves out titles that share none of its main topics, or say none', () => {
    const target = pub('netz', 'de', 'de', 'tech', {
      technology: 9,
      crime: 4,
      education: 2,
      sport: 1,
    })
    const result = moreLikeThem({
      publication: target,
      publishers: [
        target,
        pub('sports', 'de', 'de', 'tech', {sport: 20, world: 3}),
        pub('tech', 'at', 'de', 'magazine', {technology: 7, science: 2}),
        pub('unknown', 'de', 'de', 'national'),
      ],
      readable: () => true,
      kindOf: p => p.kind ?? '',
    })
    expect(result.map(p => p.id)).toEqual(['tech'])
  })

  it('goes by country and kind for a title with no topics yet', () => {
    const target = pub('stz', 'de', 'de', 'regional')
    const result = moreLikeThem({
      publication: target,
      publishers: [
        target,
        pub('far', 'es', 'es', 'national', {politics: 3}),
        pub('kind', 'at', 'de', 'regional'),
        pub('country', 'de', 'de', 'national'),
      ],
      readable: () => true,
      kindOf: p => p.kind ?? '',
    })
    expect(result.map(p => p.id)).toEqual(['country', 'kind'])
  })
})
