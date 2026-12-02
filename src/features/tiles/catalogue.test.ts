import {type app} from '#/lexicons'
import {searchCatalogue, tilesFromPosts, trendingTiles} from './catalogue'

jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 1}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))
jest.mock('#/state/session', () => ({}))
jest.mock('./permissions', () => ({}))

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

  it('shows a dozen at most', () => {
    const posts = Array.from({length: 20}, (_, i) =>
      post(`at://did:plc:author${i}/ing.dasl.masl/t`, {
        at: '2026-12-01T00:00:00.000Z',
      }),
    )
    expect(trendingTiles(posts, now)).toHaveLength(12)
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
