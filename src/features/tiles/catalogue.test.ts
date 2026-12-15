import {QueryClient} from '@tanstack/react-query'

import {type app} from '#/lexicons'
import {
  fetchTileCatalogue,
  fetchTileCategory,
  fetchTrendingTiles,
  postHeat,
  searchCatalogue,
  tilesFromPosts,
  TRENDING_LENGTH,
  trendingTiles,
} from './catalogue'

jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 1}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))
jest.mock('#/state/session', () => ({}))
// The suite runs as iOS; read the catalogue as a build with tiles does.
jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
/*
 * Who is verified: everyone but the authors named here. An author named as
 * unreachable is one whose verification cannot be read.
 */
const mockUntrusted = new Set<string>()
const mockUnreachable = new Set<string>()
jest.mock('./permissions', () => {
  const verdict = (_q: unknown, _c: unknown, did: string) =>
    mockUnreachable.has(did)
      ? Promise.reject(new Error('offline'))
      : Promise.resolve(!mockUntrusted.has(did))
  return {
    fetchTileAuthorVerdict: verdict,
    fetchIsTrustedTileAuthor: (...args: [unknown, unknown, string]) =>
      verdict(...args).catch(() => false),
  }
})
class MockNotATileError extends Error {}
class MockTileRepoGoneError extends Error {}
jest.mock('./pds', () => ({
  get TileRepoGoneError() {
    return MockTileRepoGoneError
  },
}))
jest.mock('./resolve', () => ({
  // Read when it is used: this runs before the class above exists.
  get NotATileError() {
    return MockNotATileError
  },
}))
/*
 * A tile's record is its address, and may be listed unless named here. One
 * that is gone is not a tile any more; one that is down cannot be asked for.
 */
const mockUnlisted = new Set<string>()
const mockGone = new Set<string>()
const mockDown = new Set<string>()
/* Tiles whose author's DID no longer resolves. */
const mockNoRepo = new Set<string>()
const mockRecordsRead: string[] = []
jest.mock('./installs', () => ({
  tileRecordQueryOptions: (uri: string) => ({
    queryKey: ['tile-record', uri],
    queryFn: () => {
      mockRecordsRead.push(uri)
      if (mockGone.has(uri)) {
        return Promise.reject(new MockNotATileError(uri))
      }
      if (mockNoRepo.has(uri)) {
        return Promise.reject(new MockTileRepoGoneError(uri))
      }
      return mockDown.has(uri)
        ? Promise.reject(new Error('offline'))
        : Promise.resolve({ref: {uri}})
    },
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
  mockUnreachable.clear()
  mockUnlisted.clear()
  mockGone.clear()
  mockDown.clear()
  mockNoRepo.clear()
  mockRecordsRead.length = 0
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

/*
 * An app view that answers a search for tile posts with these. One that
 * does not honour the `domain` parameter answers it with posts of other
 * kinds, or, when `silent`, with none at all.
 */
function appView(
  posts: PostView[],
  {
    honoursParam = true,
    silent = false,
    cursor,
  }: {honoursParam?: boolean; silent?: boolean; cursor?: string} = {},
) {
  const junk = silent ? [] : [post(undefined, {title: 'Not a tile'})]
  const calls: {q: string; domain?: string; cursor?: string}[] = []
  return {
    calls,
    call: (
      _method: unknown,
      params: {q: string; domain?: string; cursor?: string},
    ) => {
      calls.push({q: params.q, domain: params.domain, cursor: params.cursor})
      const byOperator = params.q.includes('domain:tiles.mu.social')
      const found = byOperator || (params.domain && honoursParam)
      return Promise.resolve({posts: found ? posts : junk, cursor})
    },
  }
}

function recent(tile: string, likes: number) {
  return post(tile, {likes, at: new Date().toISOString()})
}

const queryClient = () =>
  new QueryClient({defaultOptions: {queries: {retry: false}}})

describe('fetchTrendingTiles', () => {
  type Client = Parameters<typeof fetchTrendingTiles>[1]
  const trending = async (client: unknown, qc = queryClient()) =>
    (await fetchTrendingTiles(qc, client as Client, HIDDEN)).map(t => t.uri)

  it('leaves out what may not be listed', async () => {
    mockUnlisted.add(DOOM)
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    expect(await trending(client)).toEqual([PONG])
  })

  it('leaves out a tile whose record is gone, and one by an unverified author', async () => {
    mockGone.add(DOOM)
    mockUntrusted.add('did:plc:author1')
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    expect(await trending(client)).toEqual([])
    // The record of a tile nobody may run is not read at all.
    expect(mockRecordsRead).toEqual([DOOM])
  })

  it('stops reading records once there are enough to show', async () => {
    const tiles = Array.from(
      {length: 40},
      (_, i) => `at://did:plc:author${i}/ing.dasl.masl/tile`,
    )
    const client = appView(tiles.map((tile, i) => recent(tile, 100 - i)))
    expect(await trending(client)).toEqual(tiles.slice(0, TRENDING_LENGTH))
    expect(mockRecordsRead.length).toBe(TRENDING_LENGTH)
  })

  it('is an error, not an empty list, when nothing could be checked', async () => {
    mockDown.add(DOOM)
    mockUnreachable.add('did:plc:author1')
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    await expect(trending(client)).rejects.toThrow('offline')
  })

  it('lists what could be checked when some of it could not', async () => {
    mockDown.add(DOOM)
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    expect(await trending(client)).toEqual([PONG])
  })

  it('asks by the domain: operator when the domain parameter is ignored', async () => {
    const client = appView([recent(PONG, 5)], {
      honoursParam: false,
      cursor: 'more',
    })
    expect(await trending(client)).toEqual([PONG])
    expect(client.calls.some(c => c.q === 'domain:tiles.mu.social')).toBe(true)
    // An answer with no tile in it is not read past its first page.
    expect(client.calls.filter(c => c.domain && c.cursor)).toEqual([])
  })

  it('asks the other way when the first answer is empty', async () => {
    const client = appView([recent(PONG, 5)], {
      honoursParam: false,
      silent: true,
    })
    expect(await trending(client)).toEqual([PONG])
  })

  it('remembers what one app view takes for that app view only', async () => {
    const eurosky = appView([recent(PONG, 5)], {honoursParam: false})
    await trending(eurosky)
    eurosky.calls.length = 0
    await trending(eurosky)
    // The form that worked is asked first from then on, and alone.
    expect(eurosky.calls.every(c => !c.domain)).toBe(true)

    const bluesky = appView([recent(DOOM, 5)])
    expect(await trending(bluesky)).toEqual([DOOM])
    expect(bluesky.calls.every(c => c.domain)).toBe(true)
  })

  it('is an error when the posts cannot be searched', async () => {
    const client = {call: () => Promise.reject(new Error('offline'))}
    await expect(trending(client)).rejects.toThrow('offline')
  })
})

describe('fetchTileCatalogue', () => {
  type Client = Parameters<typeof fetchTileCatalogue>[1]

  it('holds every tile by a verified author, listable or not, and reads no record', async () => {
    mockUnlisted.add(DOOM)
    mockUntrusted.add('did:plc:author1')
    const client = appView([recent(DOOM, 50), recent(PONG, 5)])
    const tiles = await fetchTileCatalogue(
      queryClient(),
      client as unknown as Client,
    )
    expect(tiles.map(t => t.uri)).toEqual([DOOM])
    expect(mockRecordsRead).toEqual([])
  })
})

describe('fetchTileCategory', () => {
  type Client = Parameters<typeof fetchTileCategory>[1]
  const GONE = 'at://did:plc:author3/ing.dasl.masl/gone'
  const BARE = 'at://did:plc:author4/ing.dasl.masl/bare'
  const BAD = 'at://did:plc:author5/ing.dasl.masl/bad'

  it('keeps the order, less what cannot be shown', async () => {
    mockGone.add(GONE)
    mockUnlisted.add(BARE)
    mockUntrusted.add('did:plc:author5')
    const tiles = await fetchTileCategory(
      queryClient(),
      {} as Client,
      [DOOM, GONE, BARE, BAD, PONG],
      HIDDEN,
    )
    expect(tiles).toEqual([DOOM, PONG])
  })

  it('checks only as many as the first rows need, and one more', async () => {
    const tiles = Array.from(
      {length: 20},
      (_, i) => `at://did:plc:author${i}/ing.dasl.masl/tile`,
    )
    mockGone.add(tiles[1])
    const first = await fetchTileCategory(
      queryClient(),
      {} as Client,
      tiles,
      HIDDEN,
      4,
    )
    expect(first).toEqual([tiles[0], tiles[2], tiles[3], tiles[4], tiles[5]])
    // The five wanted, and one more for the one that was gone.
    expect(mockRecordsRead.length).toBe(6)
  })

  it('is an error, not an empty category, when no tile could be checked', async () => {
    mockDown.add(DOOM)
    mockDown.add(PONG)
    await expect(
      fetchTileCategory(queryClient(), {} as Client, [DOOM, PONG], HIDDEN),
    ).rejects.toThrow('offline')
  })

  it('is empty, and no error, when the only tile left is by an account that no longer resolves', async () => {
    mockNoRepo.add(DOOM)
    expect(
      await fetchTileCategory(queryClient(), {} as Client, [DOOM], HIDDEN),
    ).toEqual([])
  })

  it('is empty, and no error, when its tiles are gone', async () => {
    mockGone.add(DOOM)
    mockUntrusted.add('did:plc:author1')
    expect(
      await fetchTileCategory(
        queryClient(),
        {} as Client,
        [DOOM, PONG],
        HIDDEN,
      ),
    ).toEqual([])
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
