import {type Client} from '@atproto/lex'
import {QueryClient} from '@tanstack/react-query'

import {fetchIsTrustedTile, tileAuthorDid} from './author'

/*
 * The queries drag the session state in, which the test runner cannot load.
 * The verification query is stood in for by one that counts its fetches and
 * answers from a table.
 */
const mockVerified = new Set<string>()
const mockFetched: string[] = []
jest.mock('#/state/queries', () => ({STALE: {MINUTES: {FIVE: 300000}}}))
jest.mock('#/state/queries/profile', () => ({}))
jest.mock('#/state/queries/verification/useMuVerificationQuery', () => ({
  muVerificationQueryOptions: (
    _qc: unknown,
    _client: unknown,
    did: string,
  ) => ({
    queryKey: ['mu-verification', did],
    staleTime: 300000,
    queryFn: () => {
      mockFetched.push(did)
      return Promise.resolve({
        isVerifier: false,
        verifications: mockVerified.has(did) ? [{issuer: 'did:plc:v'}] : [],
      })
    },
  }),
}))

const DID = 'did:plc:rqbqpaaluty5v47jwciowpik'
const client = {} as Client

beforeEach(() => {
  mockVerified.clear()
  mockFetched.length = 0
})

describe('tileAuthorDid', () => {
  it('is the DID of a canonical tile URI', () => {
    expect(tileAuthorDid(`at://${DID}/ing.dasl.masl/3mx6h2wjtgq2h`)).toBe(DID)
    expect(tileAuthorDid({uri: `at://${DID}/ing.dasl.masl/x`})).toBe(DID)
  })

  it('is undefined when the URI names the repo by handle', () => {
    expect(
      tileAuthorDid({uri: 'at://pyxorium.com/ing.dasl.masl/3mx6h2wjtgq2h'}),
    ).toBeUndefined()
  })

  it('is undefined for anything that is not a tile URI', () => {
    expect(tileAuthorDid(`at://${DID}/app.bsky.feed.post/3abc`)).toBeUndefined()
    expect(tileAuthorDid('https://mu.social/')).toBeUndefined()
  })

  it("is the author of a tile in a space, not the space's authority", () => {
    expect(
      tileAuthorDid(
        `at:space/did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games/${DID}/ing.dasl.masl/x`,
      ),
    ).toBe(DID)
    // A space by itself has no author, and no handle is one in a space.
    expect(
      tileAuthorDid(
        'at:space/did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/x',
      ),
    ).toBeUndefined()
    expect(
      tileAuthorDid(
        'at:space/did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/x/verified.example/ing.dasl.masl/x',
      ),
    ).toBeUndefined()
  })
})

describe('fetchIsTrustedTile', () => {
  it('goes by the verification of the DID in the pointer', async () => {
    mockVerified.add(DID)
    const qc = new QueryClient()
    await expect(
      fetchIsTrustedTile(qc, client, `at://${DID}/ing.dasl.masl/x`),
    ).resolves.toBe(true)
    await expect(
      fetchIsTrustedTile(
        qc,
        client,
        'at://did:plc:someoneelse/ing.dasl.masl/x',
      ),
    ).resolves.toBe(false)
    expect(mockFetched).toEqual([DID, 'did:plc:someoneelse'])
  })

  /*
   * A handle would have to be resolved to check its account, and the tile is
   * loaded by a second resolution of the same name: whoever answers for the
   * name could give a verified account's DID to the one and their own to the
   * other. So a pointer by handle is refused, and nothing is looked up.
   */
  it('never trusts a pointer by handle, and resolves nothing for it', async () => {
    mockVerified.add(DID)
    const qc = new QueryClient()
    await expect(
      fetchIsTrustedTile(qc, client, 'at://verified.example/ing.dasl.masl/x'),
    ).resolves.toBe(false)
    expect(mockFetched).toEqual([])
  })

  /*
   * Anyone can make a space. Whether a tile in one may run is asked of the
   * account whose repo holds it, as for a public tile.
   */
  it('goes by the author of a tile in a space, whoever the space is of', async () => {
    mockVerified.add(DID)
    const qc = new QueryClient()
    const space = `at:space/did:plc:someoneelse/ing.dasl.tiles/games`
    await expect(
      fetchIsTrustedTile(qc, client, `${space}/${DID}/ing.dasl.masl/x`),
    ).resolves.toBe(true)
    mockVerified.clear()
    mockVerified.add('did:plc:someoneelse')
    await expect(
      fetchIsTrustedTile(
        qc,
        client,
        `at:space/did:plc:someoneelse/ing.dasl.tiles/games/did:plc:unverified/ing.dasl.masl/x`,
      ),
    ).resolves.toBe(false)
    expect(mockFetched).toEqual([DID, 'did:plc:unverified'])
  })

  it('takes a cached verdict, unless asked afresh', async () => {
    mockVerified.add(DID)
    const qc = new QueryClient()
    const tile = `at://${DID}/ing.dasl.masl/x`
    await expect(fetchIsTrustedTile(qc, client, tile)).resolves.toBe(true)
    // Withdrawn since: the cached answer still says yes, a fresh one no.
    mockVerified.clear()
    await expect(fetchIsTrustedTile(qc, client, tile)).resolves.toBe(true)
    await expect(
      fetchIsTrustedTile(qc, client, tile, {fresh: true}),
    ).resolves.toBe(false)
    expect(mockFetched).toEqual([DID, DID])
  })
})
