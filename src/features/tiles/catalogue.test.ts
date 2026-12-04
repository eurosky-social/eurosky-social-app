import {QueryClient} from '@tanstack/react-query'

import {type app} from '#/lexicons'
import {
  fetchTileCatalogue,
  fetchTileCategory,
  postHeat,
  searchCatalogue,
  tilesFromPosts,
  trendingTiles,
} from './catalogue'

jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 1}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))
jest.mock('#/state/session', () => ({}))
// The suite runs as iOS; read the catalogue as a build with tiles does.
jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
/* Who is verified: everyone but the authors named here. */
const mockUntrusted = new Set<string>()
jest.mock('./permissions', () => ({
  fetchIsTrustedTileAuthor: (_q: unknown, _c: unknown, did: string) =>
    Promise.resolve(!mockUntrusted.has(did)),
}))
/* A tile's record is its address, and may be listed unless named here. */
const mockUnlisted = new Set<string>()
const mockGone = new Set<string>()
jest.mock('./installs', () => ({
  tileRecordQueryOptions: (uri: string) => ({
    queryKey: ['tile-record', uri],
    queryFn: () =>
      mockGone.has(uri)
        ? Promise.reject(new Error('gone'))
        : Promise.resolve({ref: {uri}}),
  }),
}))
jest.mock('./curation', () => ({
  hiddenKey: () => '',
  tileIsListable: (record: {ref: {uri: string}}) =>
    !mockUnlisted.has(record.ref.uri),
}))

const HIDDEN = {tiles: [], text: [], categories: []}

beforeEach(() => {
  mockUntrusted.clear()
  mockUnlisted.clear()
  mockGone.clear()
})

type PostView = app.bsky.feed.defs.PostView

const PONG = 'at://did:plc:author1/ing.dasl.masl/pong'
const DOOM = 'at://did:plc:author2/ing.dasl.masl/doom'

let n = 0
function post(
  tile: string | undefined,
  {
    title = 'Pong',
    description = 'A retro game.',
    text = '',
    likes = 0,
    reposts = 0,
    replies = 0,
    quotes = 0,
    at = '2026-12-01T12:00:00.000Z',
  } = {},
): PostView {
  n++
  return {
    uri: `at://did:plc:poster/app.bsky.feed.post/${n}`,
    cid: 'bafy',
    author: {did: 'did:plc:poster', handle: 'poster.test'},
    indexedAt: at,
    likeCount: likes,
    repostCount: reposts,
    replyCount: replies,
    quoteCount: quotes,
    record: {
      $type: 'app.bsky.feed.post',
      text,
      createdAt: at,
      embed: {
        $type: 'app.bsky.embed.external',
        external: {
          uri: `https://tiles.mu.social/profile/did:plc:poster/post/${n}`,
          title,
          description,
          ...(tile ? {tile: {uri: tile, cid: 'bafytile'}} : {}),
        },
      },
    },
  } as unknown as PostView
}

describe('tilesFromPosts', () => {
  it('lists each tile once, with how its posts have fared', () => {
    const tiles = tilesFromPosts([
      post(PONG, {likes: 3, reposts: 1}),
      post(DOOM, {title: 'Doom', likes: 10, replies: 2, quotes: 1}),
      post(PONG, {likes: 2, at: '2026-12-02T08:00:00.000Z'}),
    ])
    expect(tiles.map(t => [t.uri, t.posts, t.score])).toEqual([
      [DOOM, 1, 13],
      [PONG, 2, 6],
    ])
    expect(tiles[1]).toMatchObject({
      did: 'did:plc:author1',
      rkey: 'pong',
      title: 'Pong',
      latest: '2026-12-02T08:00:00.000Z',
    })
  })

  it('puts the tile posted last first among those that fared the same', () => {
    const tiles = tilesFromPosts([
      post(PONG, {at: '2026-11-30T00:00:00.000Z'}),
      post(DOOM, {title: 'Doom', at: '2026-12-01T00:00:00.000Z'}),
    ])
    expect(tiles.map(t => t.uri)).toEqual([DOOM, PONG])
  })

  it('names a tile by the card of its best-faring post', () => {
    const [tile] = tilesFromPosts([
      post(PONG, {title: 'Pong (old name)', likes: 1}),
      post(PONG, {title: 'Pong', description: 'Now with sound.', likes: 9}),
    ])
    expect(tile.title).toBe('Pong')
    expect(tile.description).toBe('Now with sound.')
  })

  it('passes over posts with no tile, or a pointer by handle', () => {
    expect(
      tilesFromPosts([
        post(undefined),
        post('at://someone.example/ing.dasl.masl/x'),
        post('https://example.com/'),
      ]),
    ).toEqual([])
  })
})

describe('postHeat', () => {
  const now = Date.parse('2026-12-04T00:00:00.000Z')

  it('is the root of how a post has fared, halved every three days', () => {
    expect(
      postHeat(post(PONG, {likes: 16, at: '2026-12-04T00:00:00.000Z'}), now),
    ).toBe(4)
    expect(
      postHeat(post(PONG, {likes: 16, at: '2026-12-01T00:00:00.000Z'}), now),
    ).toBeCloseTo(2)
    expect(postHeat(post(PONG, {at: '2026-12-04T00:00:00.000Z'}), now)).toBe(0)
  })
})

describe('trendingTiles', () => {
  const now = Date.parse('2026-12-02T12:00:00.000Z')

  it('goes by the posts of the last week only', () => {
    const tiles = trendingTiles(
      [
        post(PONG, {likes: 100, at: '2026-11-01T00:00:00.000Z'}),
        post(DOOM, {title: 'Doom', likes: 2, at: '2026-12-01T00:00:00.000Z'}),
        post(PONG, {likes: 1, at: '2026-11-30T00:00:00.000Z'}),
      ],
      now,
    )
    expect(tiles.map(t => [t.uri, t.score])).toEqual([
      [DOOM, 2],
      [PONG, 1],
    ])
  })

  it('puts a tile several posts did well with before one post that did better', () => {
    const at = '2026-12-02T00:00:00.000Z'
    const tiles = trendingTiles(
      [
        post(DOOM, {likes: 30, at}),
        post(PONG, {likes: 9, at}),
        post(PONG, {likes: 9, at}),
        post(PONG, {likes: 9, at}),
      ],
      now,
    )
    // Three roots of 9 come to more than one root of 30.
    expect(tiles.map(t => t.uri)).toEqual([PONG, DOOM])
  })

  it('puts what is doing well today before what did as well days ago', () => {
    const tiles = trendingTiles(
      [
        post(PONG, {likes: 10, at: '2026-11-27T00:00:00.000Z'}),
        post(DOOM, {likes: 10, at: '2026-12-02T00:00:00.000Z'}),
      ],
      now,
    )
    expect(tiles.map(t => t.uri)).toEqual([DOOM, PONG])
  })
})

/* An app view that answers a search for tile posts with these. */
function appView(
  posts: PostView[],
  {honoursParam = true}: {honoursParam?: boolean} = {},
) {
  const junk = [post(undefined, {title: 'Not a tile'})]
  const calls: {q: string; domain?: string}[] = []
  return {
    calls,
    call: (_method: unknown, params: {q: string; domain?: string}) => {
      calls.push({q: params.q, domain: params.domain})
      const byOperator = params.q.includes('domain:tiles.mu.social')
      const found = byOperator || (params.domain && honoursParam)
      return Promise.resolve({posts: found ? posts : junk})
    },
  }
}

function recent(tile: string, likes: number) {
  return post(tile, {likes, at: new Date().toISOString()})
}

describe('fetchTileCatalogue', () => {
  const queryClient = () =>
    new QueryClient({defaultOptions: {queries: {retry: false}}})
  type Client = Parameters<typeof fetchTileCatalogue>[1]

  it('leaves out of Trending what may not be listed, and keeps it for search', async () => {
    mockUnlisted.add(DOOM)
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    const {tiles, trending} = await fetchTileCatalogue(
      queryClient(),
      client as unknown as Client,
      HIDDEN,
    )
    expect(trending.map(t => t.uri)).toEqual([PONG])
    expect(tiles.map(t => t.uri)).toEqual([DOOM, PONG])
  })

  it('leaves out a tile whose record cannot be read, and one by an unverified author', async () => {
    mockGone.add(DOOM)
    mockUntrusted.add('did:plc:author1')
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    const {tiles, trending} = await fetchTileCatalogue(
      queryClient(),
      client as unknown as Client,
      HIDDEN,
    )
    expect(trending).toEqual([])
    expect(tiles.map(t => t.uri)).toEqual([DOOM])
  })

  it('asks by the domain: operator when the domain parameter is ignored', async () => {
    const client = appView([recent(PONG, 5)], {honoursParam: false})
    const {trending} = await fetchTileCatalogue(
      queryClient(),
      client as unknown as Client,
      HIDDEN,
    )
    expect(trending.map(t => t.uri)).toEqual([PONG])
    expect(client.calls.some(c => c.q === 'domain:tiles.mu.social')).toBe(true)
  })
})

describe('fetchTileCategory', () => {
  type Client = Parameters<typeof fetchTileCategory>[1]

  it('keeps the order, less what cannot be shown', async () => {
    const GONE = 'at://did:plc:author3/ing.dasl.masl/gone'
    const BARE = 'at://did:plc:author4/ing.dasl.masl/bare'
    const BAD = 'at://did:plc:author5/ing.dasl.masl/bad'
    mockGone.add(GONE)
    mockUnlisted.add(BARE)
    mockUntrusted.add('did:plc:author5')
    const tiles = await fetchTileCategory(
      new QueryClient({defaultOptions: {queries: {retry: false}}}),
      {} as Client,
      [DOOM, GONE, BARE, BAD, PONG],
      HIDDEN,
    )
    expect(tiles).toEqual([DOOM, PONG])
  })
})

describe('searchCatalogue', () => {
  const tiles = tilesFromPosts([
    post(PONG, {text: 'Whose side are you on?'}),
    post(DOOM, {title: 'Doom', description: 'Rip and tear.'}),
  ])

  it('matches a name, a description, or what was said of the tile', () => {
    expect(searchCatalogue(tiles, 'pong').map(t => t.uri)).toEqual([PONG])
    expect(searchCatalogue(tiles, 'RIP').map(t => t.uri)).toEqual([DOOM])
    expect(searchCatalogue(tiles, 'whose side').map(t => t.uri)).toEqual([PONG])
  })

  it('wants every word, and finds nothing for none', () => {
    expect(searchCatalogue(tiles, 'pong doom')).toEqual([])
    expect(searchCatalogue(tiles, '   ')).toEqual([])
  })
})
