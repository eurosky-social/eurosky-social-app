import {toLinkCardData, toStoryCardModel} from '../card'
import {article, event, story} from './fixtures'

const outlet = (slug: string, name = slug.toUpperCase()) => ({
  slug,
  name,
  did: null,
  country: 'gb',
})

describe('toStoryCardModel', () => {
  const s = story({
    key: 'k',
    counts: {events: 2, articles: 40, outlets: 12, posts: 30},
    countries: ['fr', 'de', 'gb'],
    lead: article({
      uri: 'https://lefigaro/1',
      title: 'Le titre',
      lang: 'fr',
      outlet: outlet('figaro', 'Le Figaro'),
    }),
    events: [
      event({
        lead: article({
          uri: 'https://lefigaro/1',
          title: 'Le titre',
          lang: 'fr',
          outlet: outlet('figaro', 'Le Figaro'),
        }),
        articles: [
          article({
            uri: 'https://spiegel/1',
            title: 'Der Titel',
            lang: 'de',
            outlet: outlet('spiegel', 'SPIEGEL'),
          }),
          article({
            uri: 'https://figaro/2',
            title: 'Encore',
            lang: 'fr',
            outlet: outlet('figaro', 'Le Figaro'),
          }),
          article({
            uri: 'https://reuters/1',
            title: 'The title',
            lang: 'en',
            outlet: outlet('reuters', 'Reuters'),
            imageUrl: 'r.jpg',
          }),
        ],
      }),
    ],
  })

  it('leads with the reader’s-language headline and its outlet', () => {
    const card = toStoryCardModel(s, ['en'])!
    expect(card.headline).toBe('The title')
    expect(card.imageUrl).toBe('r.jpg')
    expect(card.outletNames).toEqual(['Reuters', 'Le Figaro', 'SPIEGEL'])
    expect(card.moreOutlets).toBe(9)
  })

  it('links to the story page and carries the headline outlet', () => {
    const card = toStoryCardModel(s, ['en'])!
    expect(card.href).toBe('/stories/k')
    expect(card.outlet?.name).toBe('Reuters')
  })

  it('names the theme through the given lookup', () => {
    const themed = story({...s, theme: 'crime-law-and-justice'})
    expect(toStoryCardModel(themed, ['en'], () => 'Crime')!.theme).toBe('Crime')
    expect(toStoryCardModel(themed, ['en'])!.theme).toBe(
      'Crime-law-and-justice',
    )
  })

  it('counts outlets, countries and mentions from the story', () => {
    const card = toStoryCardModel(s, ['en'])!
    expect(card).toMatchObject({outlets: 12, countries: 3, mentions: 30})
  })

  it('offers two other outlets’ headlines, one per outlet', () => {
    expect(toStoryCardModel(s, ['en'])!.siblings).toEqual([
      {
        outlet: outlet('figaro', 'Le Figaro'),
        title: 'Le titre',
        uri: 'https://lefigaro/1',
      },
      {
        outlet: outlet('spiegel', 'SPIEGEL'),
        title: 'Der Titel',
        uri: 'https://spiegel/1',
      },
    ])
  })

  it('falls back to the story headline when no article has a title', () => {
    const card = toStoryCardModel(
      story({headline: 'Story', lead: article({title: null}), events: []}),
      ['en'],
    )
    expect(card?.headline).toBe('Story')
  })

  it('has no card for a story with nothing to show', () => {
    expect(
      toStoryCardModel(story({headline: null, lead: null, events: []}), ['en']),
    ).toBeNull()
  })
})

describe('toLinkCardData', () => {
  it('maps an article to the in-app article page', () => {
    const link = toLinkCardData(
      article({uri: 'https://x/1', title: 'T', outlet: outlet('x', 'X')}),
    )
    expect(link.href).toBe('/article?url=https%3A%2F%2Fx%2F1')
    expect(link.outlet?.name).toBe('X')
  })

  it('names an untitled article by its address', () => {
    expect(
      toLinkCardData(article({uri: 'https://x/2', title: null})).title,
    ).toBe('https://x/2')
  })
})
