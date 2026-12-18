import {localDay} from '../events'
import {
  isReadable,
  isReadablePost,
  pickReaderArticle,
  readableStory,
  readerLanguages,
} from '../language'
import {article, event, story} from './fixtures'

const lead = article({uri: 'https://lead', lang: 'nl', imageUrl: 'lead.jpg'})

describe('pickReaderArticle', () => {
  it('uses the story lead when it is in the reader’s language', () => {
    const picked = pickReaderArticle(story({lead}), ['nl'])
    expect(picked?.article.uri).toBe('https://lead')
    expect(picked?.imageUrl).toBe('lead.jpg')
  })

  it('looks in each event’s lead, then its articles', () => {
    const s = story({
      lead,
      events: [
        event({
          lead: article({uri: 'https://e1-lead', lang: 'fr'}),
          articles: [article({uri: 'https://e1-de', lang: 'de'})],
        }),
        event({
          key: 'e2',
          lead: article({uri: 'https://e2-lead', lang: 'de'}),
          articles: [],
        }),
      ],
    })
    expect(pickReaderArticle(s, ['de'])?.article.uri).toBe('https://e1-de')
    expect(pickReaderArticle(s, ['fr'])?.article.uri).toBe('https://e1-lead')
  })

  it('tries the reader’s languages in order', () => {
    const s = story({
      lead,
      events: [
        event({
          lead: article({uri: 'https://fr', lang: 'fr'}),
          articles: [article({uri: 'https://de', lang: 'de'})],
        }),
      ],
    })
    expect(pickReaderArticle(s, ['es', 'de', 'fr'])?.article.uri).toBe(
      'https://de',
    )
  })

  it('skips articles without a title', () => {
    const s = story({
      lead,
      events: [
        event({
          lead: article({uri: 'https://untitled', lang: 'en', title: null}),
          articles: [article({uri: 'https://titled', lang: 'en'})],
        }),
      ],
    })
    expect(pickReaderArticle(s, ['en'])?.article.uri).toBe('https://titled')
  })

  it('matches regional variants by their language', () => {
    const s = story({
      lead,
      events: [event({lead: article({uri: 'https://en', lang: 'en-GB'})})],
    })
    expect(pickReaderArticle(s, ['en-US'])?.article.uri).toBe('https://en')
  })

  it('falls back to the story lead when no article is in the reader’s languages', () => {
    expect(pickReaderArticle(story({lead}), ['ja'])?.article.uri).toBe(
      'https://lead',
    )
    expect(pickReaderArticle(story({lead}), [])?.article.uri).toBe(
      'https://lead',
    )
  })

  it('uses the lead’s image when the picked article has none', () => {
    const s = story({
      lead,
      events: [event({lead: article({uri: 'https://en', imageUrl: null})})],
    })
    const picked = pickReaderArticle(s, ['en'])
    expect(picked?.article.uri).toBe('https://en')
    expect(picked?.imageUrl).toBe('lead.jpg')
  })

  it('keeps the picked article’s own image', () => {
    const s = story({
      lead,
      events: [event({lead: article({uri: 'https://en', imageUrl: 'en.jpg'})})],
    })
    expect(pickReaderArticle(s, ['en'])?.imageUrl).toBe('en.jpg')
  })

  it('has no image when neither has one', () => {
    const s = story({lead: article({imageUrl: null, lang: 'en'})})
    expect(pickReaderArticle(s, ['en'])?.imageUrl).toBeNull()
  })

  it('returns null for a story with no articles left', () => {
    expect(pickReaderArticle(story({lead: null, events: []}), ['en'])).toBe(
      null,
    )
  })

  it('falls back to another outlet’s image when the picked and lead have none', () => {
    const s = story({
      lead: article({uri: 'https://lead', imageUrl: null, lang: 'nl'}),
      events: [
        event({
          lead: article({uri: 'https://en', imageUrl: null, lang: 'en'}),
          articles: [article({uri: 'https://other', imageUrl: 'other.jpg'})],
        }),
      ],
    })
    expect(pickReaderArticle(s, ['en'])?.imageUrl).toBe('other.jpg')
  })
})

describe('readerLanguages', () => {
  it('keeps base codes, each once', () => {
    expect(readerLanguages(['en-GB', 'en', 'NL', 'pt_BR'])).toEqual([
      'en',
      'nl',
      'pt',
    ])
  })
})

describe('isReadable', () => {
  it('matches on the base language', () => {
    expect(isReadable('en-US', ['en'])).toBe(true)
    expect(isReadable('de', ['en'])).toBe(false)
  })

  it('treats an unknown language as unreadable', () => {
    expect(isReadable(null, ['en'])).toBe(false)
  })

  it('does not filter when the reader has no languages', () => {
    expect(isReadable('de', [])).toBe(true)
  })
})

describe('readableStory', () => {
  const en = article({uri: 'https://en', lang: 'en', title: 'English'})
  const de = article({uri: 'https://de', lang: 'de', title: 'Deutsch'})
  const fr = article({uri: 'https://fr', lang: 'fr', title: 'Français'})

  it('keeps only readable articles and drops events with none', () => {
    const s = story({
      lead: de,
      events: [
        event({key: 'e1', lead: de, articles: [en, fr], headline: 'Deutsch'}),
        event({key: 'e2', lead: fr, articles: [de]}),
      ],
    })
    const readable = readableStory(s, ['en'])
    expect(readable?.events.map(e => e.key)).toEqual(['e1'])
    expect(readable?.events[0].lead?.uri).toBe('https://en')
    expect(readable?.events[0].articles).toEqual([])
    expect(readable?.lead?.uri).toBe('https://en')
  })

  it('drops an event headline whose lead is unreadable', () => {
    const s = story({
      events: [event({lead: de, articles: [en], headline: 'Deutsch'})],
    })
    expect(readableStory(s, ['en'])?.events[0].headline).toBeNull()
    expect(readableStory(s, ['de'])?.events[0].headline).toBe('Deutsch')
  })

  it('drops event counts so they are counted from what is shown', () => {
    const s = story({
      events: [event({lead: en, counts: {posts: 0, articles: 9, outlets: 9}})],
    })
    expect(readableStory(s, ['en'])?.events[0].counts).toBeUndefined()
  })

  it('dates events and the story by the articles the reader can read', () => {
    const nl = article({
      uri: 'https://nl',
      lang: 'nl',
      publishedAt: '2026-12-08T12:00:00Z',
    })
    const de1 = article({
      uri: 'https://de1',
      lang: 'de',
      publishedAt: '2026-12-10T12:00:00Z',
    })
    const de2 = article({
      uri: 'https://de2',
      lang: 'de',
      publishedAt: '2026-12-11T09:30:00Z',
    })
    const s = story({
      firstSeen: '2026-12-08T12:00:00Z',
      lastSeen: '2026-12-12T08:00:00Z',
      events: [event({day: '2026-12-08', lead: nl, articles: [de2, de1]})],
    })
    const readable = readableStory(s, ['de'])
    expect(readable?.events[0].day).toBe(
      localDay(new Date('2026-12-10T12:00:00Z')),
    )
    expect(readable?.firstSeen).toBe('2026-12-10T12:00:00.000Z')
    expect(readable?.lastSeen).toBe('2026-12-11T09:30:00.000Z')
  })

  it('is null when nothing is readable', () => {
    const s = story({lead: de, events: [event({lead: de, articles: [fr]})]})
    expect(readableStory(s, ['en'])).toBeNull()
  })

  it('leaves the story alone when the reader has no languages', () => {
    const s = story({lead: de, events: [event({lead: de})]})
    expect(readableStory(s, [])).toBe(s)
  })
})

describe('isReadablePost', () => {
  const post = (langs?: unknown) => ({record: {text: 'x', langs}})

  it('keeps posts tagged with a reader language', () => {
    expect(isReadablePost(post(['en-GB']), ['en'])).toBe(true)
    expect(isReadablePost(post(['de', 'en']), ['en'])).toBe(true)
    expect(isReadablePost(post(['de']), ['en'])).toBe(false)
  })

  it('drops untagged posts unless asked to keep them', () => {
    expect(isReadablePost(post(), ['en'])).toBe(false)
    expect(isReadablePost(post([]), ['en'], {untagged: true})).toBe(true)
  })
})
