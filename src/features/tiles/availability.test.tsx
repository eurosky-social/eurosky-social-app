import {QueryClient} from '@tanstack/react-query'
import {render} from '@testing-library/react-native'

const mockResolveDidAndPds = jest.fn()
const mockCall = jest.fn()
const mockWebView = jest.fn((_props: unknown) => null)

jest.mock('#/state/session/resolve-pds', () => ({
  resolveDidAndPds: (...args: unknown[]) => mockResolveDidAndPds(...args),
}))
jest.mock('#/lib/lexClient', () => ({
  createServiceClient: () => ({call: mockCall}),
}))
jest.mock('./thumb', () => ({makeTileThumb: jest.fn()}))
jest.mock('#/alf', () => ({atoms: {}}))
jest.mock('#/components/Loader', () => ({Loader: () => null}))
jest.mock('react-native-webview', () => ({
  WebView: (props: unknown) => mockWebView(props),
}))
// The player keeps the WebView's touches with a gesture; here it only has to
// render what it wraps.
jest.mock('react-native-gesture-handler', () => {
  const gesture = {
    shouldActivateOnStart: () => gesture,
    disallowInterruption: () => gesture,
  }
  return {
    Gesture: {Native: () => gesture},
    GestureDetector: ({children}: {children: unknown}) => children,
  }
})

const TILE = 'at://did:plc:izttpdp3l6vss5crelt5kcux/ing.dasl.masl/3mcjwwoqjqs2v'

const tilePost = {
  uri: 'at://did:plc:alice/app.bsky.feed.post/3abc',
  cid: 'bafy',
  author: {did: 'did:plc:alice', handle: 'alice.test'},
  indexedAt: '2026-10-15T00:00:00.000Z',
  record: {
    $type: 'app.bsky.feed.post',
    text: '',
    createdAt: '2026-10-15T00:00:00.000Z',
    embed: {
      $type: 'app.bsky.embed.external',
      external: {
        uri: 'https://mu.social/profile/alice.test/post/3abc',
        title: 'Tile',
        description: '',
        tile: {uri: TILE},
      },
    },
  },
}

type Modules = {
  availability: typeof import('./availability')
  policy: typeof import('./policy')
  record: typeof import('./record')
  resolve: typeof import('./resolve')
  player: typeof import('./components/TilePlayer')
}

function setEnv(name: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[name]
  } else {
    process.env[name] = value
  }
}

/**
 * Loads the tiles modules as a build for `platform` would, with `setting` as
 * EXPO_PUBLIC_ENABLE_TILES_NATIVE and `tiles` as EXPO_PUBLIC_ENABLE_TILES.
 */
function load(
  platform: 'native' | 'web',
  setting?: string,
  tiles?: string,
): Modules {
  setEnv('EXPO_PUBLIC_ENABLE_TILES_NATIVE', setting)
  setEnv('EXPO_PUBLIC_ENABLE_TILES', tiles)
  let modules: Modules | undefined
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({
      ...jest.requireActual('#/env'),
      IS_NATIVE: platform === 'native',
      IS_WEB: platform === 'web',
    }))
    modules = {
      availability: require('./availability'),
      policy: require('./policy'),
      record: require('./record'),
      resolve: require('./resolve'),
      player: require('./components/TilePlayer'),
    }
  })
  return modules!
}

function queryClient() {
  return new QueryClient({defaultOptions: {queries: {retry: false}}})
}

beforeEach(() => {
  jest.clearAllMocks()
  mockResolveDidAndPds.mockResolvedValue({
    did: 'did:plc:admin',
    pds: 'https://pds.test',
  })
  mockCall.mockResolvedValue({value: {enabled: true}})
})

afterAll(() => {
  delete process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE
  delete process.env.EXPO_PUBLIC_ENABLE_TILES
})

describe('tiles in a native build, setting unset', () => {
  it('refuses to play without reading the policy or the tile', async () => {
    const {availability, policy, record, resolve} = load('native')
    expect(availability.TILES_AVAILABLE).toBe(false)
    expect(await policy.fetchTilesPaused(queryClient())).toEqual({
      enabled: false,
    })
    expect(record.getTileRef(tilePost as never)).toBe(undefined)
    await expect(resolve.fetchTileRecord(TILE)).rejects.toBeInstanceOf(
      availability.TilesUnavailableError,
    )
    expect(mockResolveDidAndPds).not.toHaveBeenCalled()
    expect(mockCall).not.toHaveBeenCalled()
  })

  it('creates no WebView', () => {
    const {player} = load('native')
    render(<player.TilePlayer uri={TILE} height={200} />)
    expect(mockWebView).not.toHaveBeenCalled()
  })

  it('stays off for anything but "true"', () => {
    expect(load('native', 'false').availability.TILES_AVAILABLE).toBe(false)
    expect(load('native', '1').availability.TILES_AVAILABLE).toBe(false)
  })
})

describe('tiles in a native build, setting on', () => {
  it('lets the policy record decide, as before', async () => {
    const {availability, policy, record} = load('native', 'true')
    expect(availability.TILES_AVAILABLE).toBe(true)
    expect(await policy.fetchTilesPaused(queryClient())).toBe(false)
    expect(mockCall).toHaveBeenCalledTimes(1)
    expect(record.getTileRef(tilePost as never)).toEqual({uri: TILE})
  })

  it('creates the WebView', () => {
    const {player} = load('native', 'true')
    render(<player.TilePlayer uri={TILE} height={200} />)
    expect(mockWebView).toHaveBeenCalled()
  })
})

describe('tiles on the web', () => {
  it('ignores the native setting: the policy record decides', async () => {
    for (const setting of [undefined, 'false']) {
      const {availability, policy, record} = load('web', setting)
      expect(availability.TILES_AVAILABLE).toBe(true)
      mockCall.mockResolvedValueOnce({value: {enabled: false}})
      expect(await policy.fetchTilesPaused(queryClient())).toEqual({
        enabled: false,
      })
      mockCall.mockResolvedValueOnce({value: {enabled: true}})
      expect(await policy.fetchTilesPaused(queryClient())).toBe(false)
      expect(record.getTileRef(tilePost as never)).toEqual({uri: TILE})
    }
  })
})

describe('tiles turned off for the build', () => {
  it('leaves them out of a web build, without reading anything', async () => {
    const {availability, policy, record, resolve} = load(
      'web',
      undefined,
      'false',
    )
    expect(availability.TILES_AVAILABLE).toBe(false)
    expect(await policy.fetchTilesPaused(queryClient())).toEqual({
      enabled: false,
    })
    expect(record.getTileRef(tilePost as never)).toBe(undefined)
    await expect(resolve.fetchTileRecord(TILE)).rejects.toBeInstanceOf(
      availability.TilesUnavailableError,
    )
    expect(mockResolveDidAndPds).not.toHaveBeenCalled()
    expect(mockCall).not.toHaveBeenCalled()
  })

  it('creates no WebView on the web', () => {
    const {player} = load('web', undefined, 'false')
    render(<player.TilePlayer uri={TILE} height={200} />)
    expect(mockWebView).not.toHaveBeenCalled()
  })

  it('overrides the native setting', () => {
    expect(load('native', 'true', 'false').availability.TILES_AVAILABLE).toBe(
      false,
    )
  })

  it('stays on for anything but "false"', () => {
    for (const tiles of [undefined, 'true', '0', '']) {
      expect(load('web', undefined, tiles).availability.TILES_AVAILABLE).toBe(
        true,
      )
    }
  })
})
