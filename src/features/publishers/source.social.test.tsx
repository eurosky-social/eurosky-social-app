import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render} from '@testing-library/react-native'

import {
  CAN_READ_PUBLISHERS,
  getPublisherRegistry,
  type PublisherRegistry,
  usePublisherRegistry,
} from './registry'
import {PublisherRegistryProvider} from './source'

jest.mock('#/state/session', () => ({useMaybePdsClient: () => ({})}))
const mockFetchOutlets = jest.fn()
jest.mock('#/features/news/dutch/queries', () => ({
  fetchDutchOutlets: (...args: unknown[]) => mockFetchOutlets(...args),
}))

/** The social product, or a news build without the API: this test's own build. */
it('mounts nothing and asks nothing where the build has no registry to read', async () => {
  expect(CAN_READ_PUBLISHERS).toBe(false)
  const before = getPublisherRegistry()
  const seen: PublisherRegistry[] = []
  function Screen() {
    seen.push(usePublisherRegistry())
    return null
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PublisherRegistryProvider>
        <Screen />
      </PublisherRegistryProvider>
    </QueryClientProvider>,
  )
  await act(async () => {})
  expect(mockFetchOutlets).not.toHaveBeenCalled()
  expect(before.pending).toBe(false)
  expect(getPublisherRegistry()).toBe(before)
  expect(seen).toEqual([before])
})
