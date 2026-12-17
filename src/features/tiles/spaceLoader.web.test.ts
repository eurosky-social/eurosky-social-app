import {isTileForbidden, type TileViewer} from './space'
import {loadSpaceTile} from './spaceLoader.web'

/*
 * The loader is `@dasl/tile-loader`'s own AT loader, run for real against a
 * network that is stood in for: a PLC directory and the author's PDS, which
 * holds the tile in a space and answers the space's methods to a request
 * that carries a credential it takes, and nothing in public.
 *
 * What gets a credential (`spaceAuthorizer`: the exchange with the viewer's
 * PDS and the space's host, and the proof of the record) is the library's,
 * tested there against a PDS. Here it is stood in for by one that hands out
 * a credential by who is asking, so that what is checked is mu's part: who
 * the loader is told is looking, where it then asks, and with what.
 */
type Asked = {space: string; audience: string; renew: boolean; record?: string}
type Session = {did?: string} | undefined
const mockMade: {session: Session; fetch: unknown}[] = []
const mockAsked: (Asked & {session: Session})[] = []
/** The credential each viewer gets, by DID; `anyone` is for no session. */
let mockCredentials: Record<string, string | undefined> = {}

jest.mock('@dasl/tile-loader/space', () => ({
  spaceAuthorizer: (options: {session: Session; fetch: unknown}) => {
    mockMade.push(options)
    return (
      space: string,
      audience: string,
      rest: Omit<Asked, 'space' | 'audience'>,
    ) => {
      mockAsked.push({session: options.session, space, audience, ...rest})
      const credential = mockCredentials[options.session?.did ?? 'anyone']
      if (!credential) {
        throw Object.assign(new Error('not let in'), {code: 'forbidden'})
      }
      return {headers: {authorization: credential}}
    }
  },
}))
// The page's mothership needs a page. The loader only hands it to the tile.
jest.mock('./mothership', () => ({getTileMothership: () => ({})}))
jest.mock('#/state/session', () => ({}))

const AUTHOR = 'did:plc:izttpdp3l6vss5crelt5kcux'
const PDS = 'https://pds.example.com'
const SPACE = 'at:space/did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games'
const TILE = `${SPACE}/${AUTHOR}/ing.dasl.masl/3mcjwwoqjqs2v`
const HTML = '<!doctype html><title>In a space</title>'
// The CID of HTML's bytes (raw, sha-256).
const HTML_CID = 'bafkreiadz5msz3oku77sy5owr6nkjwk5ll7klacb26sb5pwlrz6gybs2x4'
const MANIFEST = {
  name: 'In a space',
  resources: {
    '/': {src: {$link: HTML_CID}, 'content-type': 'text/html'},
  },
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {'content-type': 'application/json'},
  })

type Request = {url: URL; init: RequestInit | undefined}
let requests: Request[] = []
/** The credentials the PDS takes. */
let takes: string[] = []

// The loader asks by URL, as a string.
function standInNetwork(input: unknown, init?: RequestInit) {
  const url = new URL(input as string)
  requests.push({url, init})
  if (url.href === `https://plc.directory/${AUTHOR}`) {
    return Promise.resolve(
      json({
        id: AUTHOR,
        service: [
          {
            id: '#atproto_pds',
            type: 'AtprotoPersonalDataServer',
            serviceEndpoint: PDS,
          },
        ],
      }),
    )
  }
  if (
    url.origin === PDS &&
    url.pathname.startsWith('/xrpc/com.atproto.space')
  ) {
    const credential = new Headers(init?.headers).get('authorization')
    if (!credential) return Promise.resolve(json({error: 'AuthRequired'}, 401))
    if (!takes.includes(credential)) {
      return Promise.resolve(json({error: 'NotAuthorized'}, 403))
    }
    if (url.pathname.endsWith('.getRecord')) {
      return Promise.resolve(
        json({uri: TILE, value: {$type: 'ing.dasl.masl', tile: MANIFEST}}),
      )
    }
    if (url.pathname.endsWith('.getBlob')) {
      return Promise.resolve(new Response(HTML))
    }
  }
  return Promise.resolve(json({error: 'NotFound'}, 404))
}

const realFetch = globalThis.fetch
beforeEach(() => {
  mockMade.length = 0
  mockAsked.length = 0
  mockCredentials = {}
  requests = []
  takes = ['member']
  globalThis.fetch = jest.fn(standInNetwork)
})
afterAll(() => {
  globalThis.fetch = realFetch
})

const oauth = (did: string): TileViewer => ({
  kind: 'oauth',
  session: {did, fetchHandler: () => Promise.reject(new Error('not asked'))},
})
const xrpc = (method: string) =>
  requests.filter(r => r.url.pathname === `/xrpc/${method}`)

describe('loadSpaceTile', () => {
  it('loads a tile for a viewer the space lets in, as that viewer', async () => {
    mockCredentials = {'did:plc:member': 'member'}
    const viewer = oauth('did:plc:member')
    const tile = await loadSpaceTile(TILE, viewer)
    expect(tile.url).toBe(TILE)
    expect(tile.manifest.name).toBe('In a space')

    // The loader was let in with the viewer's own session, and asked for
    // the record to be proven.
    expect(mockMade).toHaveLength(1)
    expect(mockMade[0].session).toBe(
      viewer.kind === 'oauth' ? viewer.session : undefined,
    )
    expect(mockAsked).toEqual([
      {
        session: mockMade[0].session,
        space: SPACE,
        audience: AUTHOR,
        renew: false,
        record: TILE,
      },
    ])

    // The record came from the author's PDS, by the space's own method.
    const [record] = xrpc('com.atproto.space.getRecord')
    expect(record.url.origin).toBe(PDS)
    expect(Object.fromEntries(record.url.searchParams)).toEqual({
      space: SPACE,
      repo: AUTHOR,
      collection: 'ing.dasl.masl',
      rkey: '3mcjwwoqjqs2v',
    })
    expect(new Headers(record.init?.headers).get('authorization')).toBe(
      'member',
    )
    expect(xrpc('com.atproto.repo.getRecord')).toEqual([])
  })

  it('fetches its resources from the author PDS with the credential, never from the blob CDN', async () => {
    mockCredentials = {'did:plc:member': 'member'}
    const tile = await loadSpaceTile(TILE, oauth('did:plc:member'))
    const res = await tile.resolvePath('/')
    expect(res.ok).toBe(true)

    const [blob] = xrpc('com.atproto.space.getBlob')
    expect(blob.url.origin).toBe(PDS)
    expect(Object.fromEntries(blob.url.searchParams)).toEqual({
      space: SPACE,
      repo: AUTHOR,
      cid: HTML_CID,
    })
    expect(new Headers(blob.init?.headers).get('authorization')).toBe('member')
    // Nothing went anywhere but the directory and that PDS, and nothing by
    // the public method the CDN passes through.
    expect([...new Set(requests.map(r => r.url.origin))].sort()).toEqual([
      PDS,
      'https://plc.directory',
    ])
    expect(xrpc('com.atproto.sync.getBlob')).toEqual([])
  })

  it('asks with nothing of the page, and keeps nothing in a cache', async () => {
    mockCredentials = {'did:plc:member': 'member'}
    const tile = await loadSpaceTile(TILE, oauth('did:plc:member'))
    await tile.resolvePath('/')
    expect(requests.length).toBeGreaterThan(2)
    for (const {init} of requests) {
      expect(init).toMatchObject({
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
      })
    }
    // What lets the loader in asks the same way.
    const [{fetch: given}] = mockMade as {fetch: typeof fetch}[]
    await given('https://plc.directory/x')
    expect(requests.at(-1)?.init).toMatchObject({
      cache: 'no-store',
      credentials: 'omit',
    })
  })

  it('makes a loader for each session, and keeps it for that session', async () => {
    mockCredentials = {'did:plc:member': 'member', 'did:plc:other': 'member'}
    const member = oauth('did:plc:member')
    await loadSpaceTile(TILE, member)
    await loadSpaceTile(TILE, member)
    expect(mockMade).toHaveLength(1)
    // Another account signs in: its credentials are not the first one's.
    const other = oauth('did:plc:other')
    await loadSpaceTile(TILE, other)
    expect(mockMade).toHaveLength(2)
    expect(mockMade[1].session).toBe(
      other.kind === 'oauth' ? other.session : undefined,
    )
    expect(mockAsked.at(-1)?.session).toBe(mockMade[1].session)
  })

  it('is forbidden for a viewer the space does not let in', async () => {
    const error = await loadSpaceTile(TILE, oauth('did:plc:stranger')).catch(
      (e: unknown) => e,
    )
    expect(isTileForbidden(error)).toBe(true)
    // Asked as the viewer, then as anyone: refused both times, and no
    // record was asked for without a credential.
    expect(mockAsked.map(a => a.session?.did)).toEqual([
      'did:plc:stranger',
      undefined,
    ])
    expect(xrpc('com.atproto.space.getRecord')).toEqual([])
  })

  it('is forbidden when the PDS will not have the credential', async () => {
    mockCredentials = {'did:plc:former': 'revoked'}
    const error = await loadSpaceTile(TILE, oauth('did:plc:former')).catch(
      (e: unknown) => e,
    )
    expect(isTileForbidden(error)).toBe(true)
  })

  /*
   * A session from before the app asked for access to spaces is refused a
   * credential, as is someone who is not in the space. Either is then let
   * in where anyone is.
   */
  it('opens a space anyone may read for a signed-in viewer who is refused', async () => {
    mockCredentials = {anyone: 'member'}
    const tile = await loadSpaceTile(TILE, oauth('did:plc:ungranted'))
    expect(tile.manifest.name).toBe('In a space')
    expect(mockAsked.map(a => a.session?.did)).toEqual([
      'did:plc:ungranted',
      undefined,
    ])
  })

  it('asks as anyone for a viewer signed in with an app password, or not at all', async () => {
    for (const viewer of [
      {kind: 'app-password'},
      {kind: 'signed-out'},
    ] as TileViewer[]) {
      mockCredentials = {}
      const error = await loadSpaceTile(TILE, viewer).catch((e: unknown) => e)
      expect(isTileForbidden(error)).toBe(true)
      mockCredentials = {anyone: 'member'}
      expect((await loadSpaceTile(TILE, viewer)).url).toBe(TILE)
    }
    // One loader for nobody, shared, and no session was ever handed over.
    expect(mockMade.filter(made => made.session !== undefined)).toEqual([])
    expect(mockAsked.every(a => a.session === undefined)).toBe(true)
  })

  it('other failures are not forbidden, and are not asked for again as anyone', async () => {
    mockCredentials = {'did:plc:member': 'member'}
    globalThis.fetch = jest.fn(() =>
      Promise.resolve(json({error: 'InternalServerError'}, 500)),
    ) as typeof fetch
    const error = await loadSpaceTile(TILE, oauth('did:plc:member')).catch(
      (e: unknown) => e,
    )
    expect(error).toMatchObject({code: 'upstream'})
    expect(isTileForbidden(error)).toBe(false)
    expect(mockAsked.every(a => a.session?.did === 'did:plc:member')).toBe(true)
  })

  it('holds the tile to the CID that is expected of it', async () => {
    mockCredentials = {'did:plc:member': 'member'}
    const viewer = oauth('did:plc:member')
    const tile = await loadSpaceTile(TILE, viewer)
    expect(tile.cid).toEqual(expect.any(String))
    expect(tile.manifestCid).toEqual(expect.any(String))
    await expect(
      loadSpaceTile(TILE, viewer, {manifestCid: tile.manifestCid}),
    ).resolves.toMatchObject({url: TILE})
    // A record's CID given for the manifest's is another tile's.
    await expect(
      loadSpaceTile(TILE, viewer, {manifestCid: tile.cid}),
    ).rejects.toMatchObject({code: 'record-changed'})
  })

  it('takes the address of a tile in a space and no other', async () => {
    for (const not of [
      `at://${AUTHOR}/ing.dasl.masl/3mcjwwoqjqs2v`,
      SPACE,
      `${SPACE}/${AUTHOR}/app.bsky.feed.post/3mcjwwoqjqs2v`,
    ]) {
      await expect(loadSpaceTile(not, {kind: 'signed-out'})).rejects.toThrow(
        'Not a tile in a space',
      )
    }
    expect(requests).toEqual([])
    expect(mockMade).toEqual([])
  })
})
