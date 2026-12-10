import {type Client} from '@atproto/lex'
import {QueryClient} from '@tanstack/react-query'

import {resolveLink} from '../resolve'

const mockResolveTile = jest.fn<Promise<unknown>, [string]>()
const mockIsTrusted = jest.fn<Promise<boolean>, unknown[]>()
const mockPaused = jest.fn<Promise<boolean>, unknown[]>()
const mockGetLinkMeta = jest.fn<Promise<unknown>, [string, ...unknown[]]>()

// The suite runs as iOS; behave as a build with tiles does.
jest.mock('#/features/tiles/availability', () => ({TILES_AVAILABLE: true}))
jest.mock('#/features/tiles/resolve', () => ({
  resolveTile: (uri: string) => mockResolveTile(uri),
}))
jest.mock('#/features/tiles/author', () => ({
  fetchIsTrustedTile: (...args: unknown[]) => mockIsTrusted(...args),
}))
jest.mock('#/features/tiles/policy', () => ({
  fetchTilesPaused: (...args: unknown[]) => mockPaused(...args),
}))
jest.mock('#/lib/link-meta/link-meta', () => ({
  getLinkMeta: (uri: string, ...rest: unknown[]) =>
    mockGetLinkMeta(uri, ...rest),
}))
jest.mock('#/lib/link-meta/linkPreviewTelemetry', () => ({
  createLinkPreviewTelemetry: jest.fn(),
}))
jest.mock('#/lib/media/manip', () => ({downloadAndResize: jest.fn()}))
jest.mock('#/state/gallery', () => ({createComposerImage: jest.fn()}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))

/* bsky.app is an app host whatever the brand, mu.social only for Mu. */
const PAGE = 'https://bsky.app/mu.social/app/3n3mp4jg26k2v'
const REF = {
  uri: 'at://did:plc:author/ing.dasl.masl/3n3mp4jg26k2v',
  cid: 'bafyrecord',
}
const clients = {appviewClient: {} as Client, chatClient: {} as Client}

beforeEach(() => {
  jest.clearAllMocks()
  mockPaused.mockResolvedValue(false)
  mockIsTrusted.mockResolvedValue(true)
  mockResolveTile.mockResolvedValue({
    ref: REF,
    title: 'mu advent',
    description: 'A door a day',
    thumb: undefined,
  })
  mockGetLinkMeta.mockResolvedValue({
    url: PAGE,
    title: 'A page',
    description: '',
  })
})

describe("resolveLink on a link to a tile's page", () => {
  it('resolves to the tile, named by the DID it was resolved to', async () => {
    const resolved = await resolveLink(clients, PAGE, new QueryClient())

    expect(mockResolveTile).toHaveBeenCalledWith(
      'at://mu.social/ing.dasl.masl/3n3mp4jg26k2v',
    )
    expect(resolved).toMatchObject({
      type: 'external',
      uri: REF.uri,
      title: 'mu advent',
      tile: REF,
    })
    expect(mockIsTrusted).toHaveBeenCalledWith(
      expect.anything(),
      clients.appviewClient,
      REF,
    )
    expect(mockGetLinkMeta).not.toHaveBeenCalled()
  })

  it.each([
    [
      'its author is not verified',
      () => mockIsTrusted.mockResolvedValue(false),
    ],
    ['tiles are paused', () => mockPaused.mockResolvedValue(true)],
    [
      'there is no such tile',
      () => mockResolveTile.mockRejectedValue(new Error('Not a tile')),
    ],
  ])('stays an ordinary link when %s', async (_why, arrange) => {
    arrange()

    const resolved = await resolveLink(clients, PAGE, new QueryClient())

    expect(resolved).toMatchObject({type: 'external', uri: PAGE})
    expect(resolved).not.toHaveProperty('tile')
    expect(mockGetLinkMeta).toHaveBeenCalledWith(
      PAGE,
      undefined,
      expect.anything(),
    )
  })

  it('stays an ordinary link where nothing can check the tile', async () => {
    const resolved = await resolveLink(clients, PAGE)

    expect(mockResolveTile).not.toHaveBeenCalled()
    expect(resolved).toMatchObject({type: 'external', uri: PAGE})
  })

  it('leaves other links on our host alone', async () => {
    const other = 'https://bsky.app/about'
    mockGetLinkMeta.mockResolvedValue({url: other, title: 'About'})

    await resolveLink(clients, other, new QueryClient())

    expect(mockResolveTile).not.toHaveBeenCalled()
    expect(mockPaused).not.toHaveBeenCalled()
  })
})
