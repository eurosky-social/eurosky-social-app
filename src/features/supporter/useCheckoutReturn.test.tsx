import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import * as Toast from '#/components/Toast'
import {clearCheckoutReturn, isCheckoutReturn} from './checkoutReturn'
import {
  type SupporterSubscriptionStatus,
  useSupporterSubscriptionQuery,
} from './subscription'
import {useCheckoutReturn} from './useCheckoutReturn'

jest.mock('#/config/brand', () => ({
  BRAND: {name: 'Mu', decorations: {enabled: true, subscriberListUris: []}},
}))
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: {did: 'did:plc:supporter'}}),
  usePdsClient: () => ({}),
}))
jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('./checkoutReturn', () => ({
  isCheckoutReturn: jest.fn(),
  clearCheckoutReturn: jest.fn(),
}))
jest.mock('./useSupporter', () => ({
  createSupporterQueryKey: (did: string) => ['supporter', did],
}))
jest.mock('./subscription', () => ({
  ...jest.requireActual<typeof import('./subscription')>('./subscription'),
  useSupporterSubscriptionQuery: jest.fn(),
}))

const plan = {amount: '3.00', currency: 'EUR', billingMonths: 1}
const i18n = setupI18n({locale: 'en', messages: {en: {}}})
let client: QueryClient

function wrapper({children}: {children: React.ReactNode}) {
  return (
    <QueryClientProvider client={client}>
      <I18nProvider i18n={i18n}>{children}</I18nProvider>
    </QueryClientProvider>
  )
}

function respond(status: SupporterSubscriptionStatus | undefined) {
  jest.mocked(useSupporterSubscriptionQuery).mockReturnValue({
    data: status,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useSupporterSubscriptionQuery>)
}

function lastPollRequest() {
  return jest.mocked(useSupporterSubscriptionQuery).mock.calls.at(-1)?.[0]
}

beforeEach(() => {
  jest.clearAllMocks()
  client = new QueryClient()
  jest.mocked(isCheckoutReturn).mockReturnValue(true)
})
afterEach(() => client.clear())

it('stops waiting and says so when the checkout was canceled', () => {
  respond({
    active: false,
    renewing: false,
    plan,
    checkout: {status: 'canceled'},
  })
  const {result} = renderHook(() => useCheckoutReturn(), {wrapper})
  expect(result.current.awaitingActivation).toBe(false)
  expect(lastPollRequest()).toEqual({pollUntilActive: false})
  expect(Toast.show).toHaveBeenCalledWith('Payment canceled.')
  expect(clearCheckoutReturn).toHaveBeenCalled()
})

it('names an expired or failed checkout', () => {
  respond({active: false, renewing: false, plan, checkout: {status: 'expired'}})
  renderHook(() => useCheckoutReturn(), {wrapper})
  expect(Toast.show).toHaveBeenCalledWith('Checkout expired. Try again.')
  respond({active: false, renewing: false, plan, checkout: {status: 'failed'}})
  renderHook(() => useCheckoutReturn(), {wrapper})
  expect(Toast.show).toHaveBeenCalledWith('Payment failed. Try again.')
})

it('keeps waiting while the payment is processed', () => {
  respond({active: false, renewing: false, plan, checkout: {status: 'pending'}})
  const {result} = renderHook(() => useCheckoutReturn(), {wrapper})
  expect(result.current.awaitingActivation).toBe(true)
  expect(lastPollRequest()).toEqual({pollUntilActive: true})
  expect(Toast.show).not.toHaveBeenCalled()
})

it('says an unfinished checkout was not completed after a minute', () => {
  jest.useFakeTimers()
  try {
    respond({active: false, renewing: false, plan, checkout: {status: 'open'}})
    const {result} = renderHook(() => useCheckoutReturn(), {wrapper})
    act(() => jest.advanceTimersByTime(60_000))
    expect(result.current.awaitingActivation).toBe(false)
    expect(Toast.show).toHaveBeenCalledWith('Payment not completed.')
  } finally {
    jest.useRealTimers()
  }
})
