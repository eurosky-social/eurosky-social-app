import {type Client} from '@atproto/lex'
import {type NsidString} from '@atproto/syntax'
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {createQueryKey} from '#/state/queries/util'
import {usePdsClient, useSession} from '#/state/session'
import {BRAND} from '#/config/brand'
import {com} from '#/lexicons'

/* Keep the existing service NSIDs for deployed workers and OAuth clients. */
const GET_STATUS = 'social.mu.deco.getStatus'
const CREATE_CHECKOUT = 'social.mu.deco.createCheckout'
const CANCEL = 'social.mu.deco.cancel'
const REQUEST_TIMEOUT = 10_000

export type SupporterSubscriptionStatus = {
  active: boolean
  paidUntil?: string
  /**
   * Mollie will charge again. Can be true after the paid period has ended,
   * when a renewal failed.
   */
  renewing: boolean
  /** The checkout payment not applied yet, if any, as Mollie reports it. */
  checkout?: {status: CheckoutStatus}
  /**
   * Once the paid period has ended while the subscription renews: whether
   * the renewal is still being processed (a SEPA direct debit takes days) or
   * failed.
   */
  renewal?: {status: 'pending' | 'failed'}
  plan: {
    amount: string
    currency: string
    billingMonths: number
  }
}

export type CheckoutStatus =
  'open' | 'pending' | 'authorized' | 'paid' | 'canceled' | 'expired' | 'failed'

/** A checkout that ended without a payment, or undefined. */
export function failedCheckoutStatus(
  status: SupporterSubscriptionStatus | undefined,
): 'canceled' | 'expired' | 'failed' | undefined {
  const checkout = status?.checkout?.status
  return checkout === 'canceled' ||
    checkout === 'expired' ||
    checkout === 'failed'
    ? checkout
    : undefined
}

/**
 * How often to poll after returning from checkout: until the subscription is
 * active, or the checkout ended without a payment.
 */
export function checkoutPollInterval(
  status: SupporterSubscriptionStatus | undefined,
  pollUntilActive: boolean,
): number | false {
  if (!pollUntilActive || status?.active || failedCheckoutStatus(status)) {
    return false
  }
  return 2_000
}

/** What the subscription page offers for a status. */
export function getSubscriptionActions(
  status: SupporterSubscriptionStatus | undefined,
) {
  return {
    /** Whenever Mollie would charge again, also after a failed renewal. */
    canCancel: !!status?.renewing,
    /**
     * Paying again after a failed renewal replaces the old subscription. Not
     * while a renewal is still being processed: that would charge twice.
     */
    canSubscribe: !status?.active && !isRenewalPending(status),
  }
}

/** The paid period has ended and its renewal is still being processed. */
export function isRenewalPending(
  status: SupporterSubscriptionStatus | undefined,
): boolean {
  return (
    !!status &&
    !status.active &&
    status.renewing &&
    status.renewal?.status !== 'failed'
  )
}

export class SupporterSubscriptionError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message)
  }
}

const supporterSubscriptionQueryKeyRoot = 'supporter-subscription'
export const createSupporterSubscriptionQueryKey = (did: string) =>
  createQueryKey(supporterSubscriptionQueryKeyRoot, {did})

async function request<T>(
  client: Client,
  method: NsidString,
  httpMethod: 'GET' | 'POST',
): Promise<T> {
  const data = await client.call(com.atproto.server.getServiceAuth, {
    aud: BRAND.decorations.serviceDid,
    lxm: method,
  })
  const response = await fetch(
    `${BRAND.decorations.serviceUrl}/xrpc/${method}`,
    {
      method: httpMethod,
      headers: {
        authorization: `Bearer ${data.token}`,
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    },
  )
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: unknown
      message?: unknown
    }
    throw new SupporterSubscriptionError(
      typeof body.message === 'string'
        ? body.message
        : `Supporter subscription request failed (${response.status})`,
      typeof body.error === 'string' ? body.error : undefined,
    )
  }
  return (await response.json()) as T
}

export function useSupporterSubscriptionQuery({
  pollUntilActive = false,
}: {
  pollUntilActive?: boolean
} = {}) {
  const pdsClient = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did ?? ''

  return useQuery({
    queryKey: createSupporterSubscriptionQueryKey(did),
    enabled: BRAND.decorations.enabled && !!did,
    staleTime: 30_000,
    queryFn: () =>
      request<SupporterSubscriptionStatus>(pdsClient, GET_STATUS, 'GET'),
    refetchInterval: query =>
      checkoutPollInterval(query.state.data, pollUntilActive),
  })
}

export function useCreateSupporterCheckoutMutation() {
  const pdsClient = usePdsClient()
  return useMutation({
    mutationFn: () =>
      request<{checkoutUrl: string}>(pdsClient, CREATE_CHECKOUT, 'POST'),
  })
}

export function useCancelSupporterSubscriptionMutation() {
  const pdsClient = usePdsClient()
  const {currentAccount} = useSession()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () =>
      request<SupporterSubscriptionStatus>(pdsClient, CANCEL, 'POST'),
    onSuccess(status) {
      if (!currentAccount) return
      queryClient.setQueryData(
        createSupporterSubscriptionQueryKey(currentAccount.did),
        status,
      )
    },
  })
}
