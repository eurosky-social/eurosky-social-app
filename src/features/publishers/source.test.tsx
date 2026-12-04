import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, waitFor} from '@testing-library/react-native'

import {PUBLISHERS} from './publishers'
import {getPublisherRegistry} from './registry'
import {PublisherRegistrySync} from './source'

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
function sync(client = queryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <PublisherRegistrySync />
    </QueryClientProvider>,
  )
}
beforeEach(() => {
  mockClient = {}
  mockFetchOutlets.mockReset()
})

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
  answer([outlet])
  await waitFor(() =>
    expect(getPublisherRegistry().find('liberation')?.did).toBe(outlet.did),
  )
  expect(getPublisherRegistry().pending).toBe(false)
  expect(getPublisherRegistry().publishers).toHaveLength(PUBLISHERS.length + 1)
})

it.each([403, 401])(
  'stays on the bundled list when the API answers %s, without asking again',
  async status => {
    mockFetchOutlets.mockRejectedValue(new Error(`Dutch API ${status}`))
    sync()
    await waitFor(() => expect(getPublisherRegistry().pending).toBe(false))
    expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
    expect(mockFetchOutlets).toHaveBeenCalledTimes(1)
  },
)

it('never asks for a signed-out reader', async () => {
  mockClient = null
  sync()
  await waitFor(() => expect(getPublisherRegistry().pending).toBe(false))
  expect(getPublisherRegistry().publishers).toBe(PUBLISHERS)
  expect(mockFetchOutlets).not.toHaveBeenCalled()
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
