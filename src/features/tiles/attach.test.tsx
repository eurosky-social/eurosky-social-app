import {type PropsWithChildren} from 'react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {renderHook, waitFor} from '@testing-library/react-native'

import {useAttachInitialTile} from './attach'

const mockResolve = jest.fn<Promise<unknown>, [string]>()
const mockIsTrusted = jest.fn<Promise<boolean>, unknown[]>()
const mockPaused = jest.fn<Promise<boolean>, unknown[]>()
const mockToast = jest.fn<void, unknown[]>()

jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: (d: {message?: string}) => d.message ?? ''}),
}))
jest.mock('#/state/session', () => ({
  useAppviewClient: () => ({}),
  useChatClient: () => ({}),
}))
jest.mock('#/state/queries/resolve-link', () => ({
  resolveLinkQueryOptions: (_clients: unknown, url: string) => ({
    queryKey: ['resolve-link', url],
    queryFn: () => mockResolve(url),
  }),
}))
jest.mock('#/components/Toast', () => ({
  show: (...args: unknown[]) => mockToast(...args),
}))
// The suite runs as iOS; behave as a build with tiles does.
jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
jest.mock('./author', () => ({
  fetchIsTrustedTile: (...args: unknown[]) => mockIsTrusted(...args),
}))
jest.mock('./policy', () => ({
  fetchTilesPaused: (...args: unknown[]) => mockPaused(...args),
}))

const TILE = 'at://did:plc:author/ing.dasl.masl/advent'
const RESOLVED = {
  type: 'external',
  uri: TILE,
  tile: {uri: TILE, cid: 'bafyrecord'},
}

function wrapper({children}: PropsWithChildren) {
  const client = new QueryClient({
    defaultOptions: {queries: {retry: false}},
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  jest.clearAllMocks()
  mockResolve.mockResolvedValue(RESOLVED)
  mockIsTrusted.mockResolvedValue(true)
  mockPaused.mockResolvedValue(false)
})

describe('useAttachInitialTile', () => {
  it('attaches the tile the composer opened with, once', async () => {
    const dispatch = jest.fn()
    const {rerender} = renderHook(
      ({uri}: {uri: string | undefined}) => useAttachInitialTile(uri, dispatch),
      {wrapper, initialProps: {uri: TILE}},
    )
    await waitFor(() =>
      expect(dispatch).toHaveBeenCalledWith({type: 'embed_add_uri', uri: TILE}),
    )
    rerender({uri: TILE})
    rerender({uri: undefined})
    rerender({uri: TILE})
    await Promise.resolve()
    expect(dispatch).toHaveBeenCalledTimes(1)
    expect(mockToast).not.toHaveBeenCalled()
  })

  it('does nothing when the composer opened without a tile', async () => {
    const dispatch = jest.fn()
    renderHook(() => useAttachInitialTile(undefined, dispatch), {wrapper})
    await Promise.resolve()
    expect(mockPaused).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('refuses a tile whose author is not verified, and says why', async () => {
    mockIsTrusted.mockResolvedValue(false)
    const dispatch = jest.fn()
    renderHook(() => useAttachInitialTile(TILE, dispatch), {wrapper})
    await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1))
    expect(dispatch).not.toHaveBeenCalled()
  })

  it('attaches nothing while minis are paused', async () => {
    mockPaused.mockResolvedValue(true)
    const dispatch = jest.fn()
    renderHook(() => useAttachInitialTile(TILE, dispatch), {wrapper})
    await waitFor(() => expect(mockToast).toHaveBeenCalledTimes(1))
    expect(mockResolve).not.toHaveBeenCalled()
    expect(dispatch).not.toHaveBeenCalled()
  })
})
