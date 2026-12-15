import {
  BUILT_IN_TILES_CURATION,
  parseTilesCuration,
  tileIsListable,
} from './curation'
import {type TileRecord} from './resolve'

jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 300000}}}))
jest.mock('#/state/queries/util', () => ({
  createQueryKey: (root: string, args: unknown) => [root, args],
}))
jest.mock('#/lib/lexClient', () => ({createServiceClient: () => ({})}))
jest.mock('#/lib/xrpc-error', () => ({isRecordNotFoundError: () => false}))
jest.mock('./pds', () => ({}))
jest.mock('#/lexicons', () => ({com: {atproto: {repo: {}}}}))
jest.mock('./policy', () => ({TILES_POLICY_REPO: 'did:plc:admin'}))

const PONG = 'at://did:plc:author1/ing.dasl.masl/pong'
const DOOM = 'at://did:plc:author2/ing.dasl.masl/doom'

describe('parseTilesCuration', () => {
  it('reads categories and what is hidden', () => {
    expect(
      parseTilesCuration({
        categories: [{id: 'games', name: ' Games ', tiles: [PONG, DOOM]}],
        hidden: {tiles: [DOOM], text: ['An Atmochi:'], categories: ['News']},
      }),
    ).toEqual({
      categories: [{id: 'games', name: 'Games', tiles: [PONG, DOOM]}],
      hidden: {tiles: [DOOM], text: ['an atmochi:'], categories: ['news']},
    })
  })

  it('takes a tile as an address or as an entry with a note', () => {
    expect(
      parseTilesCuration({
        categories: [
          {
            id: 'games',
            name: 'Games',
            tiles: [{uri: PONG, note: 'Pong, by @someone'}, DOOM, {note: 'x'}],
          },
        ],
        hidden: {tiles: [{uri: DOOM, note: 'Doom'}]},
      }),
    ).toEqual({
      categories: [{id: 'games', name: 'Games', tiles: [PONG, DOOM]}],
      hidden: {tiles: [DOOM], text: [], categories: []},
    })
  })

  it('drops what is not a tile by DID, a tile named twice and an empty category', () => {
    const curation = parseTilesCuration({
      categories: [
        {
          id: 'games',
          name: 'Games',
          tiles: [
            PONG,
            PONG,
            'at://alice.test/ing.dasl.masl/byhandle',
            'https://example.com',
            7,
          ],
        },
        {id: 'toys', name: 'Toys', tiles: ['nothing']},
        {id: 'Bad Id', name: 'Bad', tiles: [DOOM]},
        {id: 'games', name: 'Again', tiles: [DOOM]},
      ],
    })
    expect(curation?.categories).toEqual([
      {id: 'games', name: 'Games', tiles: [PONG]},
    ])
    expect(curation?.hidden).toEqual({tiles: [], text: [], categories: []})
  })

  it('is no curation at all without a list of categories', () => {
    expect(parseTilesCuration(undefined)).toBeUndefined()
    expect(parseTilesCuration({hidden: {}})).toBeUndefined()
  })

  it("is no curation at all without one usable category, so that the build's own stands", () => {
    expect(parseTilesCuration({categories: []})).toBeUndefined()
    expect(
      parseTilesCuration({
        categories: [
          {id: 'Games', name: 'Games', tiles: [PONG]},
          {id: 'tools', name: 'Tools', tiles: ['at://typo']},
        ],
        hidden: {text: ['pets']},
      }),
    ).toBeUndefined()
  })

  it('holds a record to the limits of the lexicon', () => {
    const curation = parseTilesCuration({
      categories: [
        {id: 'games', name: 'G'.repeat(41), tiles: [PONG]},
        // 40 characters, each of several bytes and code points.
        {id: 'people', name: '👩‍👩‍👧‍👦'.repeat(16), tiles: [PONG]},
        {id: 'tools', name: '  Tools ', tiles: [DOOM]},
        ...Array.from({length: 12}, (_, i) => ({
          id: `more-${i}`,
          name: 'More',
          tiles: [PONG],
        })),
      ],
      hidden: {
        text: ['pets', 'x'.repeat(201), 'ö'.repeat(101)],
        categories: ['news', 'c'.repeat(65)],
      },
    })
    // A name that is too long gives way to the id.
    expect(curation?.categories.slice(0, 3).map(c => c.name)).toEqual([
      'games',
      '👩‍👩‍👧‍👦'.repeat(16),
      'Tools',
    ])
    expect(curation?.categories.length).toBe(12)
    expect(curation?.hidden.text).toEqual(['pets'])
    expect(curation?.hidden.categories).toEqual(['news'])
  })

  it('reads the curation the build carries', () => {
    expect(BUILT_IN_TILES_CURATION.categories.map(c => c.id)).toEqual([
      'games',
      'entertainment',
      'music-art',
      'tools',
      'learn',
    ])
    for (const category of BUILT_IN_TILES_CURATION.categories) {
      expect(category.tiles.length).toBeGreaterThan(3)
    }
  })
})

describe('tileIsListable', () => {
  const hidden = {
    tiles: [DOOM],
    text: ['an atmochi:'],
    categories: ['news'],
  }
  function record(
    uri: string,
    manifest: Record<string, unknown> = {},
  ): TileRecord {
    return {
      ref: {uri},
      did: 'did:plc:author1',
      pds: 'https://pds.test',
      manifest: {
        name: 'Pong',
        description: 'A retro game.',
        icons: [{src: '/icon.png'}],
        resources: {'/icon.png': {src: {$link: 'bafyicon'}}},
        ...manifest,
      },
    } as unknown as TileRecord
  }

  it('lists a tile with an icon of its own', () => {
    expect(tileIsListable(record(PONG), hidden)).toBe(true)
  })

  it('does not list a tile with no icon', () => {
    expect(tileIsListable(record(PONG, {icons: []}), hidden)).toBe(false)
    expect(tileIsListable(record(PONG, {icons: undefined}), hidden)).toBe(false)
  })

  it('does not list a hidden tile', () => {
    expect(tileIsListable(record(DOOM), hidden)).toBe(false)
  })

  it('does not list a tile of a hidden category, however it is spelt', () => {
    expect(
      tileIsListable(record(PONG, {categories: ['News', 'policy']}), hidden),
    ).toBe(false)
    expect(tileIsListable(record(PONG, {categories: ['games']}), hidden)).toBe(
      true,
    )
  })

  it('does not list a tile whose name or description has hidden words in it', () => {
    expect(
      tileIsListable(
        record(PONG, {description: 'An Atmochi: a virtual pet.'}),
        hidden,
      ),
    ).toBe(false)
  })
})
