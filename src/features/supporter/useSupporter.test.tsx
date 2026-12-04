import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {BRAND} from '#/config/brand'
import {router} from '#/routes'
import {hasSupporterEntitlement} from './records'
import {createSupporterQueryKey, useIsSupporter} from './useSupporter'

jest.mock('#/config/brand', () => ({
  BRAND: {decorations: {enabled: true, subscriberListUris: []}},
}))
jest.mock('./records', () => ({hasSupporterEntitlement: jest.fn()}))

const did = 'did:plc:supporter'
const list = 'at://did:plc:issuer/app.bsky.graph.list/supporters'
const config = BRAND.decorations as {
  enabled: boolean
  subscriberListUris: string[]
}
let client: QueryClient

function wrapper({children}: {children: React.ReactNode}) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
  jest.resetAllMocks()
  config.enabled = true
  config.subscriberListUris = [list]
  client = new QueryClient({
    defaultOptions: {queries: {retry: false, gcTime: Infinity}},
  })
})
afterEach(() => client.clear())

it('shares a membership lookup for repeated appearances of a profile', async () => {
  jest.mocked(hasSupporterEntitlement).mockResolvedValue(true)
  const {result} = renderHook(
    () => [useIsSupporter(did), useIsSupporter(did)],
    {wrapper},
  )
  await waitFor(() => expect(result.current).toEqual([true, true]))
  expect(hasSupporterEntitlement).toHaveBeenCalledTimes(1)
  expect(hasSupporterEntitlement).toHaveBeenCalledWith(did, [list])
})

it('keeps a lookup for as long as it is fresh after the badge unmounts', async () => {
  jest.useFakeTimers()
  // The app's default garbage-collection time, not this file's Infinity.
  const appClient = new QueryClient({defaultOptions: {queries: {retry: false}}})
  try {
    jest.mocked(hasSupporterEntitlement).mockResolvedValue(true)
    const {result, unmount} = renderHook(() => useIsSupporter(did), {
      wrapper: ({children}: {children: React.ReactNode}) => (
        <QueryClientProvider client={appClient}>{children}</QueryClientProvider>
      ),
    })
    await waitFor(() => expect(result.current).toBe(true))
    unmount()
    act(() => jest.advanceTimersByTime(10 * 60 * 1000))
    expect(appClient.getQueryData(createSupporterQueryKey(did))).toBe(true)
  } finally {
    appClient.clear()
    jest.useRealTimers()
  }
})

it('hides cached badges and makes no requests when disabled', () => {
  client.setQueryData(createSupporterQueryKey(did), true)
  config.enabled = false
  const {result} = renderHook(() => useIsSupporter(did), {wrapper})
  expect(result.current).toBe(false)
  expect(hasSupporterEntitlement).not.toHaveBeenCalled()
})

it('does not query without a DID or configured lists', () => {
  const {result} = renderHook(() => useIsSupporter(undefined), {wrapper})
  expect(result.current).toBe(false)
  config.subscriberListUris = []
  const emptyLists = renderHook(() => useIsSupporter(did), {wrapper})
  expect(emptyLists.result.current).toBe(false)
  expect(hasSupporterEntitlement).not.toHaveBeenCalled()
})

it('does not reuse entitlement cached for different trusted lists', async () => {
  client.setQueryData(createSupporterQueryKey(did), true)
  config.subscriberListUris = [`${list}-test`]
  jest.mocked(hasSupporterEntitlement).mockResolvedValue(false)
  const {result, unmount} = renderHook(() => useIsSupporter(did), {wrapper})
  expect(result.current).toBe(false)
  await waitFor(() =>
    expect(client.getQueryState(createSupporterQueryKey(did))?.status).toBe(
      'success',
    ),
  )
  expect(hasSupporterEntitlement).toHaveBeenCalledWith(did, [`${list}-test`])
  expect(result.current).toBe(false)
  unmount()
})

it('serves the subscription page at /settings/supporter only', () => {
  expect(router.matchName('SupporterSettings')?.build()).toBe(
    '/settings/supporter',
  )
  expect(router.matchPath('/settings/supporter?checkout=return')).toEqual([
    'SupporterSettings',
    {checkout: 'return'},
  ])
  expect(router.matchPath('/settings/decorations')[0]).toBe('NotFound')
})
