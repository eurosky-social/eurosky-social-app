import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {act, render, waitFor} from '@testing-library/react-native'

import {PUBLISHERS} from './publishers'
import {
  getPublisherRegistry,
  type PublisherRegistry,
  usePublisherRegistry,
} from './registry'
import {PublisherRegistryProvider} from './source'

jest.mock('./registry', () => ({
  ...jest.requireActual<typeof import('./registry')>('./registry'),
  CAN_READ_PUBLISHERS: true,
}))
let mockClient: object | null = {}
jest.mock('#/state/session', () => ({useMaybePdsClient: () => mockClient}))
const mockFetchOutlets = jest.fn()
jest.mock('#/features/news/dutch/queries', () => ({
  fetchDutchOutlets: (...args: unknown[]) => mockFetchOutlets(...args),
}))

const outlet = {
  slug: 'liberation',
  did: 'did:plc:liberation',
  name: 'Libération',
  language: 'fr',
  domains: ['liberation.fr'],
}
/** As the app's client: a failed read is not retried. */
const queryClient = () =>
  new QueryClient({defaultOptions: {queries: {retry: false}}})
/** Every registry a screen below the provider rendered with, in order. */
let seen: PublisherRegistry[] = []
function Screen() {
  seen.push(usePublisherRegistry())
  return null
}
/** One account's tree, keyed as `App` keys it, so a new account remounts it. */
function tree(account: string, client: QueryClient) {
  return (
    <QueryClientProvider key={account} client={client}>
      <PublisherRegistryProvider>
        <Screen />
      </PublisherRegistryProvider>
    </QueryClientProvider>
  )
}
function sync(client = queryClient()) {
  return render(tree('account', client))
}
beforeEach(() => {
  mockClient = {}
  mockFetchOutlets.mockReset()
  seen = []
})
afterEach(() => onlineManager.setOnline(true))

it('fills the registry from the API and waits for it meanwhile', async () => {
  let answer!: (outlets: object[]) => void
  mockFetchOutlets.mockReturnValue(
    new Promise(resolve => {
      answer = resolve
    }),
  )
  sync()
  await waitFor(() => expect(mockFetchOutlets).toHaveBeenCalledTimes(1))
  expect(getPublisherRegistry().pending).toBe(true)
  expect(getPublisherRegistry().find('liberation')).toBeUndefined()
  act(() => answer([outlet]))
  await waitFor(() =>
    expect(getPublisherRegistry().find('liberation')?.did).toBe(outlet.did),
  )
  expect(getPublisherRegistry().pending).toBe(false)
  expect(getPublisherRegistry().publishers).toHaveLength(PUBLISHERS.length + 1)
  /* Screens read the same registry, and never one that is not pending yet. */
  expect(seen[0].pending).toBe(true)
  expect(seen.at(-1)).toBe(getPublisherRegistry())
})

it.each([403, 401])(
  'stays on the bundled list when the API answers %s, without asking again',
  async status => {
    mockFetchOutlets.mockRejectedValue(new Error(`Dutch API ${status}`))
    sync()
    await waitFor(() => expect(mockFetchOutlets).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(seen.at(-1)?.pending).toBe(false))
    expect(seen[0].pending).toBe(true)
    expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
    expect(mockFetchOutlets).toHaveBeenCalledTimes(1)
  },
)

it('never asks for a signed-out reader', async () => {
  mockClient = null
  sync()
  await waitFor(() => expect(getPublisherRegistry().pending).toBe(false))
  expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
  expect(seen.every(registry => !registry.pending)).toBe(true)
  expect(mockFetchOutlets).not.toHaveBeenCalled()
})

it('falls back to the bundled list offline with nothing persisted, and asks when back online', async () => {
  onlineManager.setOnline(false)
  mockFetchOutlets.mockResolvedValue([outlet])
  sync()
  await waitFor(() => expect(getPublisherRegistry().pending).toBe(false))
  expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
  expect(seen.at(-1)?.pending).toBe(false)
  expect(mockFetchOutlets).not.toHaveBeenCalled()
  act(() => onlineManager.setOnline(true))
  await waitFor(() =>
    expect(getPublisherRegistry().find('liberation')).toBeDefined(),
  )
})

it('keeps the last good answer when a refresh fails', async () => {
  const client = queryClient()
  mockFetchOutlets.mockResolvedValueOnce([outlet])
  const first = sync(client)
  await waitFor(() =>
    expect(getPublisherRegistry().find('liberation')).toBeDefined(),
  )
  first.unmount()
  mockFetchOutlets.mockRejectedValue(new Error('offline'))
  await client.invalidateQueries()
  sync(client)
  await waitFor(() => expect(mockFetchOutlets).toHaveBeenCalledTimes(2))
  await waitFor(() =>
    expect(client.getQueryCache().getAll()[0].state.isInvalidated).toBe(false),
  )
  /* Still a success, so the persister keeps it on the device. */
  expect(client.getQueryCache().getAll()[0].state.status).toBe('success')
  expect(getPublisherRegistry().find('liberation')).toBeDefined()
})

describe('when the account changes', () => {
  async function signedInWithOutlets() {
    mockFetchOutlets.mockResolvedValue([outlet])
    const view = render(tree('did:plc:first', queryClient()))
    await waitFor(() => expect(seen.at(-1)?.find('liberation')).toBeDefined())
    seen = []
    return view
  }

  it("never shows a refused account the previous account's outlets", async () => {
    const view = await signedInWithOutlets()
    mockFetchOutlets.mockRejectedValue(new Error('Dutch API 403'))
    view.rerender(tree('did:plc:second', queryClient()))
    await waitFor(() => expect(seen.at(-1)?.pending).toBe(false))
    expect(seen[0].pending).toBe(true)
    expect(seen.every(registry => !registry.find('liberation'))).toBe(true)
    expect(seen.at(-1)?.publishers).toBe(PUBLISHERS)
  })

  it('is on the bundled list from the first render after signing out', async () => {
    const view = await signedInWithOutlets()
    mockClient = null
    view.rerender(tree('signed-out', queryClient()))
    expect(seen.length).toBeGreaterThan(0)
    expect(
      seen.every(
        registry => registry.publishers === PUBLISHERS && !registry.pending,
      ),
    ).toBe(true)
  })

  it('waits from the first render after signing in', async () => {
    mockClient = null
    const view = render(tree('signed-out', queryClient()))
    seen = []
    mockClient = {}
    mockFetchOutlets.mockResolvedValue([outlet])
    view.rerender(tree('did:plc:first', queryClient()))
    expect(seen[0].pending).toBe(true)
    await waitFor(() => expect(seen.at(-1)?.find('liberation')).toBeDefined())
  })
})
