import {readableListStories} from '../readableList'
import {article, event, story} from './fixtures'

const en = article({uri: 'https://en', lang: 'en', title: 'English'})
const en2 = article({
  uri: 'https://en2',
  lang: 'en',
  title: 'English too',
  outlet: {slug: 'other', did: null, name: 'Other', country: 'ie'},
})
const de = article({uri: 'https://de', lang: 'de', title: 'Deutsch'})
const fr = article({uri: 'https://fr', lang: 'fr', title: 'Français'})

describe('readableListStories', () => {
  it('leaves out a story the reader can read nothing of', () => {
    const unreadable = story({
      key: 'de',
      lead: de,
      events: [event({lead: de, articles: [fr]})],
    })
    expect(readableListStories([unreadable], ['en'])).toEqual([])
  })

  it('keeps a story by only the articles the reader can read', () => {
    const mixed = story({
      key: 'mixed',
      lead: de,
      events: [event({lead: de, articles: [en, fr, en2]})],
    })
    const [shown] = readableListStories([mixed], ['en'])
    expect(shown.lead?.uri).toBe('https://en')
    const uris = shown.events.flatMap(e =>
      [e.lead, ...e.articles].map(a => a?.uri),
    )
    expect(uris).toEqual(['https://en', 'https://en2'])
  })

  it('leads with the service’s pick in the reader’s languages', () => {
    /* The list carries a sample of articles; the service knows them all. */
    const sampled = story({
      key: 'sampled',
      lead: de,
      leadIn: en,
      events: [event({lead: de, articles: [fr]})],
    })
    const [shown] = readableListStories([sampled], ['en'])
    expect(shown.lead?.uri).toBe('https://en')
    expect(shown.events).toEqual([])
  })

  it('ignores a pick that is not in the reader’s languages', () => {
    const wrong = story({key: 'wrong', lead: de, leadIn: fr, events: []})
    expect(readableListStories([wrong], ['en'])).toEqual([])
  })

  it('keeps the service’s order', () => {
    const a = story({key: 'a', lead: en, events: [event({lead: en})]})
    const b = story({key: 'b', lead: de, events: [event({lead: de})]})
    const c = story({key: 'c', lead: en2, events: [event({lead: en2})]})
    expect(readableListStories([a, b, c], ['en']).map(s => s.key)).toEqual([
      'a',
      'c',
    ])
  })
})
