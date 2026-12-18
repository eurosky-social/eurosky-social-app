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

  it('keeps a picture from any article when the readable ones have none', () => {
    /* A picture isn't text: the reader doesn't need to read it. */
    const pictured = story({
      key: 'pictured',
      lead: {...de, imageUrl: 'https://img/de.jpg'},
      events: [
        event({lead: {...de, imageUrl: 'https://img/de.jpg'}, articles: [en]}),
      ],
    })
    const [shown] = readableListStories([pictured], ['en'])
    expect(shown.lead?.uri).toBe('https://en')
    expect(shown.lead?.imageUrl).toBe('https://img/de.jpg')
  })

  it('keeps a readable article’s own picture', () => {
    const own = story({
      key: 'own',
      lead: {...de, imageUrl: 'https://img/de.jpg'},
      events: [event({lead: {...en, imageUrl: 'https://img/en.jpg'}})],
    })
    const [shown] = readableListStories([own], ['en'])
    expect(shown.lead?.imageUrl).toBe('https://img/en.jpg')
  })

  it('prefers a readable picture to one in another language', () => {
    const both = story({
      key: 'both',
      lead: {...de, imageUrl: 'https://img/de.jpg'},
      events: [
        event({
          lead: en,
          articles: [{...en2, imageUrl: 'https://img/en2.jpg'}],
        }),
      ],
    })
    const [shown] = readableListStories([both], ['en'])
    const pictures = [
      shown.lead,
      ...shown.events.flatMap(e => [e.lead, ...e.articles]),
    ]
      .map(a => a?.imageUrl)
      .filter(Boolean)
    expect(pictures).toEqual(['https://img/en2.jpg'])
  })
})
