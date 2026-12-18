import {
  eventArticles,
  relatedStories,
  storyTimeline,
  toStoryTopLine,
} from '../storyPage'
import {article, event, story} from './fixtures'

describe('toStoryTopLine', () => {
  it('uses the reader’s-language article and the story’s numbers', () => {
    const top = toStoryTopLine(
      story({
        lead: article({uri: 'https://nl', lang: 'nl', title: 'NL'}),
        events: [
          event({
            lead: article({
              uri: 'https://en',
              lang: 'en',
              title: 'EN',
              summary: 'English summary',
            }),
          }),
        ],
        countries: ['gb', 'nl', 'de'],
        languages: ['en', 'nl'],
        counts: {events: 1, posts: 4, articles: 12, outlets: 5},
      }),
      ['en'],
    )
    expect(top.headline).toBe('EN')
    expect(top.summary).toBe('English summary')
    expect(top).toMatchObject({
      outlets: 5,
      articles: 12,
      countries: 3,
      languages: 2,
    })
  })

  it('falls back to the lead’s summary', () => {
    const top = toStoryTopLine(
      story({lead: article({summary: 'Lead summary'})}),
      ['en'],
    )
    expect(top.summary).toBe('Lead summary')
  })
})

describe('storyTimeline', () => {
  const at = (uri: string, publishedAt: string) => article({uri, publishedAt})

  it('counts articles by the day they were published, filling quiet days', () => {
    const timeline = storyTimeline([
      event({
        day: '2026-12-06',
        lead: at('https://a', '2026-12-06T11:00:00Z'),
        articles: [
          at('https://b', '2026-12-06T12:30:00Z'),
          /* Published days after the event began: counts on its own day. */
          at('https://c', '2026-12-09T11:30:00Z'),
        ],
      }),
      event({
        day: '2026-12-09',
        lead: at('https://d', '2026-12-09T12:15:00Z'),
        /* The same article in two events counts once. */
        articles: [at('https://a', '2026-12-06T11:00:00Z')],
      }),
    ])
    expect(timeline).toEqual([
      {day: '2026-12-06', articles: 2},
      {day: '2026-12-07', articles: 0},
      {day: '2026-12-08', articles: 0},
      {day: '2026-12-09', articles: 2},
    ])
  })

  it('keeps only the latest days', () => {
    const timeline = storyTimeline(
      [
        event({
          lead: at('https://a', '2026-10-01T12:00:00Z'),
          articles: [at('https://b', '2026-12-09T12:00:00Z')],
        }),
      ],
      5,
    )
    expect(timeline.map(d => d.day)).toEqual([
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
  })

  it('is empty without articles', () => {
    expect(storyTimeline([])).toEqual([])
    expect(storyTimeline([event({lead: null, articles: []})])).toEqual([])
  })
})

describe('eventArticles', () => {
  it('lists the lead first and each article once', () => {
    const lead = article({uri: 'https://lead'})
    const other = article({uri: 'https://other'})
    expect(
      eventArticles({lead, articles: [other, lead]}).map(a => a.uri),
    ).toEqual(['https://lead', 'https://other'])
  })
})

describe('relatedStories', () => {
  it('leaves out this story and keeps at most six', () => {
    const stories = Array.from({length: 9}, (_, i) => story({key: `k${i}`}))
    const related = relatedStories(stories, 'k0')
    expect(related.map(s => s.key)).toEqual([
      'k1',
      'k2',
      'k3',
      'k4',
      'k5',
      'k6',
    ])
  })
})
