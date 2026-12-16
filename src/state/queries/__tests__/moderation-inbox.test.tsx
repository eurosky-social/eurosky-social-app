import {type PropsWithChildren} from 'react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {renderHook, waitFor} from '@testing-library/react-native'

import {useModerationInboxUnreadCountQuery} from '#/state/queries/moderation-inbox'
import {type Features} from '#/analytics/features'
import {tools} from '#/lexicons'

const mockCall = jest.fn()
let mockInboxFlag: boolean | undefined

/** Uses the checked-in policy unless a test overrides the inbox flag. */
jest.mock('#/analytics/features', () => {
  const actual = jest.requireActual<typeof import('#/analytics/features')>(
    '#/analytics/features',
  )
  return {
    ...actual,
    features: {
      ...actual.features,
      enabled: (feature: Features) =>
        feature === actual.Features.ModerationInboxEnable &&
        mockInboxFlag !== undefined
          ? mockInboxFlag
          : actual.features.enabled(feature),
    },
  }
})

jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('#/state/session', () => ({
  useFirstPartyProxyClient: () => ({call: mockCall}),
  useSession: () => ({
    hasSession: true,
    currentAccount: {did: 'did:plc:viewer'},
  }),
}))

function renderUnreadCount() {
  const queryClient = new QueryClient({
    defaultOptions: {queries: {gcTime: Infinity, retry: false}},
  })
  const wrapper = ({children}: PropsWithChildren) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
  return renderHook(() => useModerationInboxUnreadCountQuery(), {wrapper})
}

beforeEach(() => {
  jest.clearAllMocks()
  mockInboxFlag = undefined
})

it('does not request the unread count with ModerationInboxEnable off (checked-in policy)', async () => {
  const {result} = renderUnreadCount()
  await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))
  expect(result.current.isPending).toBe(true)
  expect(result.current.data).toBeUndefined()
  expect(mockCall).not.toHaveBeenCalled()
})

it('requests the unread count when ModerationInboxEnable is on', async () => {
  mockInboxFlag = true
  mockCall.mockResolvedValue({unreadCounts: {total: 3}})
  const {result} = renderUnreadCount()
  await waitFor(() => expect(result.current.isSuccess).toBe(true))
  expect(mockCall).toHaveBeenCalledWith(
    tools.ozone.inbox.getUnreadCount,
    {},
    expect.anything(),
  )
  expect(result.current.data?.unreadCounts.total).toBe(3)
})
