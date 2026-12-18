import {type DutchArticleLookup} from '#/features/news/dutch/types'
import {toArticlePage} from '../articlePage'
import {article, event} from './fixtures'

function lookup(
  overrides: Partial<DutchArticleLookup> = {},
): DutchArticleLookup {
  return {
    uri: 'https://own',
    known: true,
    title: 'Own title',
    publishedAt: '2026-12-09T08:00:00Z',
    postUri: 'at://did:plc:pub/app.bsky.feed.post/1',
    outlet: {slug: 'own', did: null, name: 'Own Outlet', country: 'gb'},
    pending: false,
    event: {id: 1, key: 'e1', day: '2026-12-09'},
    thread: {
      id: 1,
      key: 'k1',
      kind: 'story',
      headline: 'Story headline',
      theme: null,
    },
    topics: [],
    ...overrides,
  }
}

const own = (o = {}) =>
  article({
    uri: 'https://own',
    summary: 'Own summary',
    imageUrl: 'own.jpg',
    outlet: {slug: 'own', did: null, name: 'Own Outlet', country: 'gb'},
    ...o,
  })
const other = (slug: string, uri = `https://${slug}`) =>
  article({uri, outlet: {slug, did: null, name: slug, country: 'de'}})

describe('toArticlePage', () => {
  it('takes picture and summary from its own row in the event', () => {
    const page = toArticlePage(lookup(), event({lead: own(), articles: []}))
    expect(page).toMatchObject({
      title: 'Own title',
      summary: 'Own summary',
      imageUrl: 'own.jpg',
      outletName: 'Own Outlet',
      story: {key: 'k1', headline: 'Story headline'},
      publisherPostUri: 'at://did:plc:pub/app.bsky.feed.post/1',
    })
  })

  it('lists other outlets once each, never its own outlet', () => {
    const page = toArticlePage(
      lookup(),
      event({
        lead: other('a'),
        articles: [
          own(),
          own({uri: 'https://own-2'}),
          other('a', 'https://a-2'),
          other('b'),
          other('c'),
          other('d'),
          other('e'),
        ],
      }),
    )
    expect(page.otherVersions.map(a => a.uri)).toEqual([
      'https://a',
      'https://b',
      'https://c',
      'https://d',
    ])
  })

  it('keeps the event’s link-matched posts only', () => {
    const page = toArticlePage(
      lookup(),
      event({
        lead: own(),
        posts: [
          {
            uri: 'at://x/1',
            did: 'd',
            handle: null,
            text: '',
            createdAt: '',
            how: 'link',
          },
          {
            uri: 'at://x/2',
            did: 'd',
            handle: null,
            text: '',
            createdAt: '',
            how: 'keywords',
          },
        ],
      }),
    )
    expect(page.postUris).toEqual(['at://x/1'])
  })

  it('shows the header and publisher post only without an event', () => {
    const page = toArticlePage(lookup({event: null, pending: true}), undefined)
    expect(page.summary).toBeNull()
    expect(page.imageUrl).toBeNull()
    expect(page.otherVersions).toEqual([])
    expect(page.postUris).toEqual([])
    expect(page.publisherPostUri).toBe('at://did:plc:pub/app.bsky.feed.post/1')
  })

  it('has no story for a recurring thread', () => {
    const page = toArticlePage(
      lookup({
        thread: {
          id: 1,
          key: 'k',
          kind: 'recurring',
          headline: 'Weather',
          theme: null,
        },
      }),
      undefined,
    )
    expect(page.story).toBeNull()
  })
})
