import {
  parseCatalogueTile,
  parseCatalogueTiles,
  rankTrending,
} from './catalogue'

jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 1, THIRTY: 1}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))
jest.mock('#/state/session', () => ({}))
jest.mock('./permissions', () => ({}))

const DID = 'did:plc:6vxjigxrqizmbo56gojxico3'
const answer = (over: Record<string, unknown> = {}) => ({
  uri: `at://${DID}/ing.dasl.masl/3mzl5yvfay72f`,
  did: DID,
  handle: 'thunderbird.cafe',
  rkey: '3mzl5yvfay72f',
  name: 'Live Pong',
  description: 'Play Pong with others.',
  icon: `https://appmosphe.re/img/${DID}/bafkreia3z2`,
  likeCount: 1,
  createdAt: '2026-11-05T15:17:17.295Z',
  author: {
    did: DID,
    handle: 'thunderbird.cafe',
    displayName: 'Full City Roast',
    avatar: 'https://cdn.bsky.app/img/avatar/plain/x/y@jpeg',
  },
  ...over,
})

describe('parseCatalogueTile', () => {
  it('reads a tile as the index answers it', () => {
    expect(parseCatalogueTile(answer())).toEqual({
      uri: `at://${DID}/ing.dasl.masl/3mzl5yvfay72f`,
      did: DID,
      rkey: '3mzl5yvfay72f',
      name: 'Live Pong',
      description: 'Play Pong with others.',
      icon: `https://appmosphe.re/img/${DID}/bafkreia3z2`,
      likeCount: 1,
      createdAt: '2026-11-05T15:17:17.295Z',
      author: {
        did: DID,
        handle: 'thunderbird.cafe',
        displayName: 'Full City Roast',
        avatar: 'https://cdn.bsky.app/img/avatar/plain/x/y@jpeg',
      },
    })
  })

  it('builds the address from the DID and the key, whatever `uri` says', () => {
    const tile = parseCatalogueTile(
      answer({uri: 'at://did:plc:someoneelse/ing.dasl.masl/other'}),
    )
    expect(tile?.uri).toBe(`at://${DID}/ing.dasl.masl/3mzl5yvfay72f`)
  })

  it('refuses a tile with no DID, a handle for one, or a bad key', () => {
    expect(parseCatalogueTile(answer({did: undefined}))).toBe(undefined)
    expect(parseCatalogueTile(answer({did: 'thunderbird.cafe'}))).toBe(
      undefined,
    )
    expect(parseCatalogueTile(answer({rkey: 'a/b'}))).toBe(undefined)
    expect(parseCatalogueTile('nope')).toBe(undefined)
    expect(parseCatalogueTile(null)).toBe(undefined)
  })

  it('takes images from https addresses only, and text as text', () => {
    const tile = parseCatalogueTile(
      answer({
        icon: 'javascript:alert(1)',
        name: 42,
        description: 'x'.repeat(1000),
        likeCount: 'many',
        author: {avatar: 'http://plain.example/a.png', handle: 7},
      }),
    )
    expect(tile?.icon).toBe(undefined)
    expect(tile?.author.avatar).toBe(undefined)
    expect(tile?.author.handle).toBe(undefined)
    expect(tile?.name).toBe('')
    expect(tile?.description).toHaveLength(400)
    expect(tile?.likeCount).toBe(0)
  })
})

describe('parseCatalogueTiles', () => {
  it('lists each tile once and drops what is malformed', () => {
    const tiles = parseCatalogueTiles({
      tiles: [answer(), answer(), {did: 'x'}, answer({rkey: 'second'})],
    })
    expect(tiles.map(t => t.rkey)).toEqual(['3mzl5yvfay72f', 'second'])
  })

  it('is empty for an answer that is not a list of tiles', () => {
    expect(parseCatalogueTiles(undefined)).toEqual([])
    expect(parseCatalogueTiles({tiles: 'no'})).toEqual([])
    expect(parseCatalogueTiles([])).toEqual([])
  })
})

describe('rankTrending', () => {
  it('puts the most liked first, and the newest first among equals', () => {
    const tiles = parseCatalogueTiles({
      tiles: [
        answer({rkey: 'old', likeCount: 0, createdAt: '2026-01-01T00:00:00Z'}),
        answer({rkey: 'new', likeCount: 0, createdAt: '2026-11-01T00:00:00Z'}),
        answer({
          rkey: 'liked',
          likeCount: 3,
          createdAt: '2025-01-01T00:00:00Z',
        }),
        answer({
          rkey: 'likedNew',
          likeCount: 3,
          createdAt: '2026-06-01T00:00:00Z',
        }),
      ],
    })
    expect(rankTrending(tiles).map(t => t.rkey)).toEqual([
      'likedNew',
      'liked',
      'new',
      'old',
    ])
  })
})
