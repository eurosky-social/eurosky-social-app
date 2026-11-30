import { type DecoConfig, type HttpOptions, timedFetch } from './config.ts'
import {
  type MollieClient,
  type MollieMandate,
  type MolliePayment,
  type MollieSubscription,
} from './types.ts'

const MOLLIE_API = 'https://api.mollie.com/v2'

export class MollieApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

export function createMollieClient(
  config: DecoConfig,
  http: HttpOptions = {},
): MollieClient {
  const fetch = timedFetch(http)

  async function request<T>(
    path: string,
    init: RequestInit = {},
    idempotencyKey?: string,
  ): Promise<T> {
    const response = await fetch(`${MOLLIE_API}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${config.mollieApiKey}`,
        accept: 'application/json',
        ...(init.body ? { 'content-type': 'application/json' } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...init.headers,
      },
    })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      throw new MollieApiError(
        `Mollie ${init.method || 'GET'} ${path} failed (${response.status}): ${
          body.slice(0, 500)
        }`,
        response.status,
      )
    }
    if (response.status === 204) return undefined as T
    return (await response.json()) as T
  }

  async function getSubscription(
    customerId: string,
    subscriptionId: string,
  ): Promise<MollieSubscription | null> {
    try {
      return await request<MollieSubscription>(
        `/customers/${encodeURIComponent(customerId)}/subscriptions/${
          encodeURIComponent(subscriptionId)
        }`,
      )
    } catch (error) {
      if (error instanceof MollieApiError && error.status === 404) return null
      throw error
    }
  }

  const amount = {
    currency: config.mollieCurrency,
    value: config.mollieAmount,
  }
  const webhookUrl = `${config.publicUrl}/mollie/webhook`
  const interval = config.billingMonths === 1
    ? '1 month'
    : `${config.billingMonths} months`

  return {
    createCustomer(did, idempotencyKey) {
      return request<{ id: string }>(
        '/customers',
        {
          method: 'POST',
          body: JSON.stringify({
            name: did,
            metadata: { did, product: 'deco' },
          }),
        },
        idempotencyKey,
      )
    },
    createFirstPayment({ did, customerId, idempotencyKey }) {
      return request<MolliePayment>(
        '/payments',
        {
          method: 'POST',
          body: JSON.stringify({
            amount,
            customerId,
            sequenceType: 'first',
            description: config.mollieDescription,
            redirectUrl: config.checkoutRedirectUrl,
            webhookUrl,
            metadata: { did, product: 'deco', kind: 'first' },
          }),
        },
        idempotencyKey,
      )
    },
    getPayment(id) {
      return request<MolliePayment>(`/payments/${encodeURIComponent(id)}`)
    },
    getMandate(customerId, mandateId) {
      return request<MollieMandate>(
        `/customers/${encodeURIComponent(customerId)}/mandates/${
          encodeURIComponent(mandateId)
        }`,
      )
    },
    async listSubscriptions(customerId) {
      const result = await request<{
        _embedded?: { subscriptions?: MollieSubscription[] }
      }>(
        `/customers/${encodeURIComponent(customerId)}/subscriptions?limit=250`,
      )
      return result._embedded?.subscriptions ?? []
    },
    getSubscription,
    createSubscription({
      did,
      customerId,
      amount: subscriptionAmount,
      firstPaymentId,
      startDate,
      idempotencyKey,
    }) {
      return request<{ id: string }>(
        `/customers/${encodeURIComponent(customerId)}/subscriptions`,
        {
          method: 'POST',
          body: JSON.stringify({
            amount: subscriptionAmount,
            interval,
            startDate,
            description: config.mollieDescription,
            webhookUrl,
            metadata: { did, product: 'deco', firstPaymentId },
          }),
        },
        idempotencyKey,
      )
    },
    async listSubscriptionPayments(customerId, subscriptionId) {
      const result = await request<{
        _embedded?: { payments?: MolliePayment[] }
      }>(
        `/customers/${encodeURIComponent(customerId)}/subscriptions/${
          encodeURIComponent(subscriptionId)
        }/payments?limit=10`,
      )
      return result._embedded?.payments ?? []
    },
    async cancelSubscription(customerId, subscriptionId) {
      try {
        await request<void>(
          `/customers/${encodeURIComponent(customerId)}/subscriptions/${
            encodeURIComponent(subscriptionId)
          }`,
          { method: 'DELETE' },
        )
      } catch (error) {
        /*
         * A repeated cancel or a dashboard-side cancellation is already in
         * the desired state. Mollie answers 404 for a subscription it does
         * not know and 422 for one already canceled or completed; check the
         * latter rather than trust any 422.
         */
        if (!(error instanceof MollieApiError)) throw error
        if (error.status === 404) return
        if (error.status === 422) {
          const current = await getSubscription(customerId, subscriptionId)
          if (
            !current || current.status === 'canceled' ||
            current.status === 'completed'
          ) {
            return
          }
        }
        throw error
      }
    },
  }
}
