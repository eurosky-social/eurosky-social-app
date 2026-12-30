import { type DecoConfig } from './config.ts'
import { grantRkey, stableRkey } from './grants.ts'
import {
  CallerAuthError,
  type CallerVerifier,
  type DecoDb,
  type GrantClient,
  type ListItem,
  type MollieClient,
  type MolliePayment,
  type MollieSubscription,
  type Subscriber,
} from './types.ts'

export const GET_STATUS = 'social.mu.deco.getStatus'
export const CREATE_CHECKOUT = 'social.mu.deco.createCheckout'
export const CANCEL = 'social.mu.deco.cancel'

const MAX_WEBHOOK_BODY = 8 * 1024
const SWEEP_LIMIT = 100
const DAY_MS = 24 * 60 * 60 * 1000
/**
 * An orphaned list item must be older than this before the sweep removes it.
 * Longer than Mollie's 26 hours of webhook retries, so a payment whose
 * database write is still being retried keeps its list item.
 */
const ORPHAN_MIN_AGE_MS = 2 * DAY_MS

/** Payment states reported for a pending checkout. */
const CHECKOUT_STATUSES = new Set([
  'open',
  'pending',
  'authorized',
  'paid',
  'canceled',
  'expired',
  'failed',
])

/** Subscription states in which Mollie can still take a payment. */
const RENEWING_STATUSES = new Set(['pending', 'active', 'suspended'])

export type ServiceDependencies = {
  config: DecoConfig
  db: DecoDb
  mollie: MollieClient
  grants: GrantClient
  verifier: CallerVerifier
  now?: () => Date
  randomId?: () => string
}

class HttpError extends Error {
  constructor(
    public status: number,
    public error: string,
    message: string,
  ) {
    super(message)
  }
}

function addBillingMonths(value: Date, months: number): Date {
  const next = new Date(value)
  const day = next.getUTCDate()
  next.setUTCDate(1)
  next.setUTCMonth(next.getUTCMonth() + months)
  const lastDay = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0),
  ).getUTCDate()
  next.setUTCDate(Math.min(day, lastDay))
  return next
}

/**
 * Mollie's subscription start date: the calendar day in Mollie's time zone
 * (Europe/Amsterdam) on which the paid period ends, and never before today
 * there, which Mollie rejects.
 */
export function mollieStartDate(paidUntil: string, now: Date): string {
  const day = (value: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Amsterdam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(value)
  const start = day(new Date(paidUntil))
  const today = day(now)
  return start < today ? today : start
}

export function paidUntilFor(paidAt: string, billingMonths: number): string {
  const date = new Date(paidAt)
  if (Number.isNaN(date.valueOf())) throw new Error('Invalid Mollie paidAt')
  return addBillingMonths(date, billingMonths).toISOString()
}

function metadataDid(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== 'object') return undefined
  const did = (metadata as Record<string, unknown>).did
  return typeof did === 'string' && did.startsWith('did:') ? did : undefined
}

/** Months in a Mollie interval such as `1 month` or `12 months`. */
function intervalMonths(interval: string | undefined): number | undefined {
  const match = interval?.match(/^(\d+) months?$/)
  const months = match ? Number(match[1]) : NaN
  return months >= 1 && months <= 12 ? months : undefined
}

function metadataProduct(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== 'object') return undefined
  const product = (metadata as Record<string, unknown>).product
  return typeof product === 'string' ? product : undefined
}

function metadataFirstPaymentId(metadata: unknown): string | undefined {
  if (!metadata || typeof metadata !== 'object') return undefined
  const id = (metadata as Record<string, unknown>).firstPaymentId
  return typeof id === 'string' ? id : undefined
}

function sameAmount(
  left: { currency: string; value: string },
  right: { currency: string; value: string },
): boolean {
  return left.currency === right.currency && left.value === right.value
}

/**
 * A chargeback, or a refund of the whole amount. A partial refund is a
 * deliberate gesture from us and leaves the membership alone.
 */
function isReversed(payment: MolliePayment): boolean {
  const chargedBack = cents(payment.amountChargedBack?.value)
  const refunded = cents(payment.amountRefunded?.value)
  return chargedBack > 0 ||
    (refunded > 0 && refunded >= cents(payment.amount.value))
}

/** A Mollie amount string in whole cents, avoiding float comparisons. */
function cents(value: string | undefined): number {
  return Math.round(Number(value || 0) * 100)
}

/** Started at Mollie but not settled: neither reusable nor replaceable. */
function isCheckoutInFlight(payment: MolliePayment): boolean {
  return payment.status === 'pending' || payment.status === 'authorized'
}

/** Compares digests, so neither the content nor the length leaks by timing. */
async function safeEqual(left: string, right: string): Promise<boolean> {
  const digest = async (value: string) =>
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
    )
  const [a, b] = await Promise.all([digest(left), digest(right)])
  let difference = 0
  for (let index = 0; index < a.length; index++) {
    difference |= a[index] ^ b[index]
  }
  return difference === 0
}

async function idempotencyKey(prefix: string, value: string): Promise<string> {
  return `${prefix}-${await stableRkey(value)}`
}

export function createDecoService(deps: ServiceDependencies) {
  const now = deps.now || (() => new Date())
  const randomId = deps.randomId || (() => crypto.randomUUID())
  const cors = {
    'access-control-allow-origin': deps.config.allowedOrigin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-max-age': '86400',
  }

  function currentPrice() {
    return {
      currency: deps.config.mollieCurrency,
      value: deps.config.mollieAmount,
    }
  }

  function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        ...cors,
      },
    })
  }

  function isRenewing(subscriber: Subscriber | null): boolean {
    if (!subscriber) return false
    // A subscription waiting for its mandate will be created by the sweep.
    if (subscriber.pendingSubscriptionPaymentId) return true
    return !!subscriber.subscriptionId && !subscriber.subscriptionCanceledAt
  }

  /**
   * The recurring subscription for a paid first payment. Mollie forgets
   * idempotency keys after an hour, but webhook retries run for 26 hours and
   * the sweep retries for longer, so reuse one already created for this
   * payment (for example before a failed list write) instead of charging
   * twice. One that was canceled or completed meanwhile is never replaced:
   * it is returned as canceled.
   */
  async function subscriptionForFirstPayment(args: {
    did: string
    customerId: string
    paymentId: string
    amount: { currency: string; value: string }
    paidUntil: string
    subscriptions: MollieSubscription[]
  }): Promise<{ id: string; canceled: boolean }> {
    const existing = args.subscriptions
      .filter((subscription) =>
        metadataFirstPaymentId(subscription.metadata) === args.paymentId
      )
      .sort((a, b) =>
        Number(RENEWING_STATUSES.has(b.status)) -
        Number(RENEWING_STATUSES.has(a.status))
      )[0]
    if (existing) {
      return {
        id: existing.id,
        canceled: !RENEWING_STATUSES.has(existing.status),
      }
    }
    const created = await deps.mollie.createSubscription({
      did: args.did,
      customerId: args.customerId,
      amount: args.amount,
      firstPaymentId: args.paymentId,
      startDate: mollieStartDate(args.paidUntil, now()),
      idempotencyKey: `subscription-${args.paymentId}`,
    })
    return { id: created.id, canceled: false }
  }

  async function renewingSubscriptions(
    customerId: string,
  ): Promise<MollieSubscription[]> {
    return (await deps.mollie.listSubscriptions(customerId)).filter(
      (subscription) => RENEWING_STATUSES.has(subscription.status),
    )
  }

  /** Renewing subscriptions this service created for a customer. */
  async function ourRenewingSubscriptions(
    customerId: string,
  ): Promise<MollieSubscription[]> {
    return (await renewingSubscriptions(customerId)).filter(
      (subscription) => metadataProduct(subscription.metadata) === 'deco',
    )
  }

  /** Whether Mollie may still be retrying the webhook of a payment. */
  async function webhookMayStillCome(paymentId: string): Promise<boolean> {
    const payment = await deps.mollie.getPayment(paymentId)
    const at = Date.parse(payment.paidAt ?? payment.createdAt)
    return !Number.isFinite(at) || now().valueOf() - at < ORPHAN_MIN_AGE_MS
  }

  /**
   * Cancels every renewing subscription of the supporter except the stored
   * one, so a customer is never charged twice per period: after a failed
   * renewal the old subscription is still active, and two first payments
   * applied at once each create one. A subscription whose first payment is
   * not applied yet is left to that payment's webhook, which stores it and
   * then cancels this one, until Mollie has stopped retrying it; so is one the
   * sweep is creating for a pending mandate. Whichever first payment is
   * applied last wins.
   */
  async function cancelOtherSubscriptions(did: string): Promise<void> {
    const subscriber = await deps.db.get(did)
    if (!subscriber) return
    for (
      const subscription of await ourRenewingSubscriptions(
        subscriber.customerId,
      )
    ) {
      const firstPaymentId = metadataFirstPaymentId(subscription.metadata)
      if (
        firstPaymentId &&
        !(await deps.db.hasProcessedPayment(firstPaymentId)) &&
        !(await deps.db.hasReversal(firstPaymentId)) &&
        await webhookMayStillCome(firstPaymentId)
      ) {
        continue
      }
      /*
       * Decide against the row as it is now, after the checks above: another
       * first payment may have been applied meanwhile and stored this very
       * subscription. A payment counts as processed only together with its
       * subscription ID, so this read shows it, or a later one, as stored.
       */
      const current = await deps.db.get(did)
      if (!current) return
      if (subscription.id === current.subscriptionId) continue
      if (
        firstPaymentId &&
        firstPaymentId === current.pendingSubscriptionPaymentId
      ) {
        continue
      }
      await deps.mollie.cancelSubscription(
        subscriber.customerId,
        subscription.id,
      )
    }
  }

  /**
   * After the paid period of a renewing subscription has ended: whether its
   * renewal is still on its way or failed. A SEPA direct debit takes about
   * five business days to settle, so `pending` is normal for a few days and
   * must not read as a failure, nor allow paying a second time. Undefined
   * while the period runs, or without a stored subscription.
   */
  async function renewalState(
    subscriber: Subscriber | null,
  ): Promise<'pending' | 'failed' | undefined> {
    if (
      !subscriber?.subscriptionId || subscriber.subscriptionCanceledAt ||
      !subscriber.paidUntil
    ) {
      return undefined
    }
    const nowMs = now().valueOf()
    const paidUntilMs = Date.parse(subscriber.paidUntil)
    if (paidUntilMs > nowMs) return undefined
    const payments = await deps.mollie.listSubscriptionPayments(
      subscriber.customerId,
      subscriber.subscriptionId,
    )
    /*
     * Mollie creates the renewal on the due date, which can be a little
     * before the stored time of day; anything older paid an earlier period.
     */
    const renewal = payments
      .filter((payment) =>
        Date.parse(payment.createdAt) >= paidUntilMs - 2 * DAY_MS
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
    if (!renewal) {
      // Mollie creates it on the due date; a day or two late is not normal.
      return nowMs <= paidUntilMs + 2 * DAY_MS ? 'pending' : 'failed'
    }
    if (renewal.status === 'paid') {
      return isReversed(renewal) ? 'failed' : 'pending'
    }
    return renewal.status === 'open' || isCheckoutInFlight(renewal)
      ? 'pending'
      : 'failed'
  }

  function statusBody(subscriber: Subscriber | null) {
    const paidUntil = subscriber?.paidUntil
    return {
      active: !!paidUntil && paidUntil > now().toISOString(),
      ...(paidUntil ? { paidUntil } : {}),
      /*
       * Mollie will charge again. Independent of `active`: after a failed
       * renewal the period has ended but the subscription still renews.
       */
      renewing: isRenewing(subscriber),
      plan: {
        amount: deps.config.mollieAmount,
        currency: deps.config.mollieCurrency,
        billingMonths: deps.config.billingMonths,
      },
    }
  }

  /**
   * The state of a checkout that has not been applied yet, so the page can
   * tell a canceled or failed payment from one still being processed. Read
   * from Mollie; left out when Mollie cannot be reached.
   */
  async function checkoutState(
    subscriber: Subscriber | null,
  ): Promise<{ status: string } | undefined> {
    if (!subscriber?.checkoutPaymentId) return undefined
    try {
      const payment = await deps.mollie.getPayment(subscriber.checkoutPaymentId)
      // A refunded or charged-back checkout is over; it is not "paid".
      if (isReversed(payment)) return undefined
      return CHECKOUT_STATUSES.has(payment.status)
        ? { status: payment.status }
        : undefined
    } catch (error) {
      console.warn('[deco] could not read the checkout payment', { error })
      return undefined
    }
  }

  async function getStatus(request: Request): Promise<Response> {
    const did = await deps.verifier.verify(request, GET_STATUS)
    const subscriber = await deps.db.get(did)
    const checkout = await checkoutState(subscriber)
    let renewal: 'pending' | 'failed' | undefined
    try {
      renewal = await renewalState(subscriber)
    } catch (error) {
      // Say nothing rather than claim the renewal failed.
      console.warn('[deco] could not read the renewal', { error })
      renewal = 'pending'
    }
    return json({
      ...statusBody(subscriber),
      ...(checkout ? { checkout } : {}),
      ...(renewal ? { renewal: { status: renewal } } : {}),
    })
  }

  async function createCheckout(request: Request): Promise<Response> {
    const did = await deps.verifier.verify(request, CREATE_CHECKOUT)
    let subscriber = await deps.db.get(did)
    if (statusBody(subscriber).active) {
      throw new HttpError(
        409,
        'SubscriptionActive',
        'The subscription is already active',
      )
    }
    /*
     * A renewal still settling would charge on top of a new first payment;
     * a failed one is replaced by paying again.
     */
    if (await renewalState(subscriber) === 'pending') {
      throw new HttpError(
        409,
        'RenewalPending',
        'The renewal payment is still being processed',
      )
    }

    if (subscriber?.checkoutPaymentId) {
      const payment = await deps.mollie.getPayment(
        subscriber.checkoutPaymentId,
      )
      // A checkout opened before a price change is not offered again.
      if (
        payment.status === 'open' &&
        sameAmount(payment.amount, currentPrice())
      ) {
        const checkoutUrl = payment._links?.checkout?.href ||
          subscriber.checkoutUrl
        if (checkoutUrl) return json({ checkoutUrl })
      }
      if (payment.status === 'paid' && !isReversed(payment)) {
        /*
         * Paid but not applied, for example because its webhook kept failing
         * until Mollie gave up. Apply it now rather than wait for a webhook
         * that may never come.
         */
        await processPayment(payment)
        throw new HttpError(
          409,
          'PaymentProcessing',
          'The payment is being activated',
        )
      }
      if (isCheckoutInFlight(payment) && !isReversed(payment)) {
        throw new HttpError(
          409,
          'PaymentProcessing',
          'The payment is being processed',
        )
      }
      await deps.db.clearCheckout(did, payment.id, now().toISOString())
      subscriber = await deps.db.get(did)
      // Another request replaced it meanwhile: offer that one.
      if (subscriber?.checkoutPaymentId || subscriber?.checkoutNonce) {
        return createCheckoutFor(did, subscriber)
      }
    }
    return createCheckoutFor(did, subscriber)
  }

  /**
   * Starts, or joins, the checkout attempt of the stored nonce. Concurrent
   * requests store one nonce between them, and the nonce is Mollie's
   * idempotency key, so they all get the same payment.
   */
  async function createCheckoutFor(
    did: string,
    subscriber: Subscriber | null,
  ): Promise<Response> {
    if (subscriber?.checkoutPaymentId && subscriber.checkoutUrl) {
      return json({ checkoutUrl: subscriber.checkoutUrl })
    }

    let customerId = subscriber?.customerId
    if (!customerId) {
      const customer = await deps.mollie.createCustomer(
        did,
        await idempotencyKey('customer', did),
      )
      customerId = customer.id
      subscriber = await deps.db.putCustomer(
        did,
        customerId,
        now().toISOString(),
      )
    }

    await deps.db.beginCheckout({
      did,
      customerId,
      nonce: randomId(),
      now: now().toISOString(),
    })
    subscriber = await deps.db.get(did)
    if (statusBody(subscriber).active) {
      throw new HttpError(
        409,
        'SubscriptionActive',
        'The subscription is already active',
      )
    }
    if (subscriber?.checkoutPaymentId && subscriber.checkoutUrl) {
      return json({ checkoutUrl: subscriber.checkoutUrl })
    }
    const nonce = subscriber?.checkoutNonce
    if (!nonce) throw new Error('Checkout attempt was not stored')
    const payment = await deps.mollie.createFirstPayment({
      did,
      customerId,
      idempotencyKey: `checkout-${nonce}`,
    })
    const checkoutUrl = payment._links?.checkout?.href
    if (!checkoutUrl) {
      throw new Error('Mollie payment did not include a checkout URL')
    }
    await deps.db.setPendingCheckout({
      did,
      nonce,
      paymentId: payment.id,
      checkoutUrl,
      now: now().toISOString(),
    })
    return json({ checkoutUrl })
  }

  async function cancel(request: Request): Promise<Response> {
    const did = await deps.verifier.verify(request, CANCEL)
    let subscriber = await deps.db.get(did)
    if (!subscriber) {
      throw new HttpError(
        409,
        'SubscriptionInactive',
        'There is no subscription to cancel',
      )
    }
    /*
     * Allowed whenever a subscription still renews, also after the paid
     * period: a failed renewal leaves it active in Mollie. Every renewing
     * subscription of the customer is canceled, not only the stored one:
     * one created by a sweep or webhook that has not stored it yet, or left
     * over from a race, would otherwise keep charging. One already canceled
     * in Mollie (dashboard, failed mandate) is only recorded. A sweep may
     * store a new subscription meanwhile, so check again before answering.
     * Repeating a cancel changes nothing.
     */
    let canceledAny = false
    for (let attempt = 0; attempt < 3; attempt++) {
      const renewing = await ourRenewingSubscriptions(subscriber.customerId)
      if (!isRenewing(subscriber) && renewing.length === 0) break
      for (const subscription of renewing) {
        await deps.mollie.cancelSubscription(
          subscriber.customerId,
          subscription.id,
        )
      }
      canceledAny = true
      // Also drops a subscription still waiting for its mandate.
      await deps.db.markCanceled({
        did,
        subscriptionId: subscriber.subscriptionId ?? null,
        now: now().toISOString(),
      })
      subscriber = (await deps.db.get(did))!
    }
    if (isRenewing(subscriber)) {
      throw new Error('The subscription kept renewing after canceling')
    }
    if (!canceledAny && !subscriber.subscriptionId) {
      throw new HttpError(
        409,
        'SubscriptionInactive',
        'There is no subscription to cancel',
      )
    }
    return json(statusBody(subscriber))
  }

  /** The supporter a Mollie payment belongs to, or null if it is not ours. */
  async function findSubscriber(
    payment: MolliePayment,
  ): Promise<Subscriber | null> {
    const didFromMetadata = metadataDid(payment.metadata)
    let subscriber = didFromMetadata ? await deps.db.get(didFromMetadata) : null
    if (!subscriber && payment.customerId) {
      subscriber = await deps.db.getByCustomerId(payment.customerId)
    }
    if (!subscriber || subscriber.customerId !== payment.customerId) return null
    return subscriber
  }

  /** IDs of the subscriptions a payment paid for or started. */
  async function subscriptionsOfPayment(
    payment: MolliePayment,
    customerId: string,
  ): Promise<string[]> {
    if (payment.sequenceType === 'recurring') {
      return payment.subscriptionId ? [payment.subscriptionId] : []
    }
    return (await deps.mollie.listSubscriptions(customerId))
      .filter((subscription) =>
        metadataFirstPaymentId(subscription.metadata) === payment.id
      )
      .map((subscription) => subscription.id)
  }

  /**
   * A chargeback or full refund: stop the billing agreement the payment
   * belongs to. When that is the current agreement, the paid period ends now
   * and the list item goes at once, without a grace period. A dispute over an
   * old, already replaced agreement leaves the current one alone.
   */
  async function reversePayment(payment: MolliePayment): Promise<void> {
    if (await deps.db.hasReversal(payment.id)) return
    const found = await findSubscriber(payment)
    if (!found) {
      console.warn('[deco] ignoring reversal of an unknown payment', {
        paymentId: payment.id,
      })
      return
    }
    /*
     * Record first, so a "paid" webhook for this payment still in flight can
     * no longer apply it, then decide on the row as it is now: a payment
     * applied before the record is reflected in it.
     */
    await deps.db.recordReversal({
      paymentId: payment.id,
      did: found.did,
      now: now().toISOString(),
    })
    const subscriber = (await deps.db.get(found.did)) ?? found
    const ofPayment = await subscriptionsOfPayment(
      payment,
      subscriber.customerId,
    )
    /*
     * Whether the payment belongs to the current agreement. A row from before
     * agreements were tracked has no agreement payment: then only a payment
     * that started the stored subscription, or any first payment when there
     * is no subscription at all, counts.
     */
    const current = payment.sequenceType === 'recurring'
      ? !!payment.subscriptionId &&
        payment.subscriptionId === subscriber.subscriptionId
      : subscriber.agreementPaymentId
      ? subscriber.agreementPaymentId === payment.id
      : !subscriber.subscriptionId ||
        ofPayment.includes(subscriber.subscriptionId)

    const toCancel = new Set(ofPayment)
    if (current && subscriber.subscriptionId) {
      toCancel.add(subscriber.subscriptionId)
    }
    for (const id of toCancel) {
      const subscription = await deps.mollie.getSubscription(
        subscriber.customerId,
        id,
      )
      if (subscription && RENEWING_STATUSES.has(subscription.status)) {
        await deps.mollie.cancelSubscription(subscriber.customerId, id)
      }
    }
    if (current) await deps.grants.remove(subscriber.did, subscriber.grantRkey)
    await deps.db.applyReversal({
      paymentId: payment.id,
      did: subscriber.did,
      now: now().toISOString(),
      endMembership: current,
      cancelStored: !!subscriber.subscriptionId &&
        toCancel.has(subscriber.subscriptionId),
    })
  }

  async function webhookPayment(request: Request): Promise<Response> {
    const contentLength = Number(request.headers.get('content-length') || 0)
    if (contentLength > MAX_WEBHOOK_BODY) {
      throw new HttpError(413, 'InvalidRequest', 'Webhook body is too large')
    }
    const raw = await request.text()
    if (raw.length > MAX_WEBHOOK_BODY) {
      throw new HttpError(413, 'InvalidRequest', 'Webhook body is too large')
    }

    let paymentId: string | undefined
    if (request.headers.get('content-type')?.includes('application/json')) {
      let body: { id?: unknown } | null
      try {
        body = JSON.parse(raw) as { id?: unknown } | null
      } catch {
        throw new HttpError(400, 'InvalidRequest', 'Malformed webhook body')
      }
      if (typeof body?.id === 'string') paymentId = body.id
    } else {
      paymentId = new URLSearchParams(raw).get('id') || undefined
    }
    if (!paymentId) {
      throw new HttpError(400, 'InvalidRequest', 'Missing Mollie payment id')
    }

    // Mollie webhooks carry only an object id. Re-fetching it with our API key
    // is the authenticity check; no caller-supplied payment details are trusted.
    await processPayment(await deps.mollie.getPayment(paymentId))
    return json({ received: true })
  }

  /** Applies a payment as Mollie reports it now. Safe to repeat. */
  async function processPayment(payment: MolliePayment): Promise<void> {
    // The Mollie account may take payments for other products too.
    const product = metadataProduct(payment.metadata)
    if (product !== undefined && product !== 'deco') {
      console.warn('[deco] ignoring a payment for another product', {
        paymentId: payment.id,
      })
      return
    }
    /*
     * Reversals first: a chargeback usually arrives for a payment that was
     * already processed. Mollie's current state is always re-fetched, so a
     * replayed or late "paid" notification for a reversed payment ends here.
     */
    if (isReversed(payment)) {
      await reversePayment(payment)
      return
    }
    /*
     * Check before any subscription or PDS side effects. A replay after expiry
     * must not restore list membership or overwrite a newer subscription.
     */
    if (await deps.db.hasProcessedPayment(payment.id)) {
      // A retry after a failure past the database write finishes the job.
      if (payment.sequenceType === 'first') {
        const subscriber = await findSubscriber(payment)
        if (subscriber) await cancelOtherSubscriptions(subscriber.did)
      }
      return
    }
    if (payment.status !== 'paid') {
      // Failed, expired and canceled payments never extend entitlement.
      return
    }

    const subscriber = await findSubscriber(payment)
    if (!subscriber || !payment.customerId) {
      throw new HttpError(
        400,
        'UnknownPayment',
        'Payment is not associated with a supporter checkout',
      )
    }

    const isFirst = payment.sequenceType === 'first' ||
      payment.id === subscriber.checkoutPaymentId
    /*
     * A first payment must be at the current price, or be the checkout this
     * supporter opened before a price change: they agreed to that amount, and
     * their subscription keeps it. A renewal is checked against its own
     * subscription, so a price change does not cut off subscribers who
     * signed up at the old price.
     */
    if (isFirst) {
      if (
        !sameAmount(payment.amount, currentPrice()) &&
        payment.id !== subscriber.checkoutPaymentId
      ) {
        throw new HttpError(
          400,
          'UnexpectedPayment',
          'Payment amount does not match the subscription price',
        )
      }
    }
    /*
     * A renewal pays for its own subscription's interval, so changing
     * BILLING_MONTHS does not change what existing subscriptions get.
     */
    let billingMonths = deps.config.billingMonths
    if (!isFirst) {
      const subscription = payment.subscriptionId
        ? await deps.mollie.getSubscription(
          payment.customerId,
          payment.subscriptionId,
        )
        : null
      if (!subscription || !sameAmount(payment.amount, subscription.amount)) {
        throw new HttpError(
          400,
          'UnexpectedPayment',
          'Payment amount does not match its subscription',
        )
      }
      billingMonths = intervalMonths(subscription.interval) ?? billingMonths
    }
    /*
     * A fresh first payment starts a new billing agreement. The previous
     * subscription may have been canceled, even if its ID is still stored.
     * A recurring payment never replaces the stored ID: a late payment from a
     * canceled subscription must not hide the current one from `cancel`.
     */
    let subscriptionId = isFirst
      ? undefined
      : subscriber.subscriptionId ?? payment.subscriptionId
    const paidAt = payment.paidAt
    if (!paidAt) throw new Error('Paid Mollie payment has no paidAt timestamp')
    const paidUntil = paidUntilFor(paidAt, billingMonths)

    let pendingSubscriptionPaymentId: string | undefined
    let subscriptionCanceledAt: string | undefined
    if (isFirst) {
      const subscriptions = await deps.mollie.listSubscriptions(
        payment.customerId,
      )
      const mandate = payment.mandateId
        ? await deps.mollie.getMandate(payment.customerId, payment.mandateId)
        : null
      /*
       * The payment is paid, so the period is granted either way. The
       * subscription needs a valid mandate; while it is pending, the sweep
       * creates the subscription once it becomes valid.
       */
      const alreadyCreated = subscriptions.some(
        (subscription) =>
          metadataFirstPaymentId(subscription.metadata) === payment.id,
      )
      if (mandate?.status === 'valid' || alreadyCreated) {
        const subscription = await subscriptionForFirstPayment({
          did: subscriber.did,
          customerId: payment.customerId,
          paymentId: payment.id,
          amount: payment.amount,
          paidUntil,
          subscriptions,
        })
        subscriptionId = subscription.id
        if (subscription.canceled) subscriptionCanceledAt = now().toISOString()
      } else if (mandate?.status === 'pending') {
        pendingSubscriptionPaymentId = payment.id
      } else {
        console.warn('[deco] first payment without a usable mandate', {
          paymentId: payment.id,
        })
      }
    }

    const grant = await deps.grants.put(subscriber.did)
    const applied = await deps.db.applyPaidPayment({
      paymentId: payment.id,
      isFirst,
      did: subscriber.did,
      customerId: payment.customerId,
      subscriptionId,
      subscriptionCanceledAt,
      pendingSubscriptionPaymentId,
      paidUntil,
      grantRkey: grant.rkey,
      grantUri: grant.uri,
      paidAt,
    })
    if (!applied) {
      await undoReversedPayment(subscriber.did, subscriptionId)
      return
    }
    /*
     * After the database write, so that a concurrent first payment sees this
     * one as applied, and this subscription as the stored one.
     */
    /*
     * A renewal from a subscription other than the stored one means two are
     * charging; stop the extra one.
     */
    if (isFirst || payment.subscriptionId !== subscriber.subscriptionId) {
      await cancelOtherSubscriptions(subscriber.did)
    }
  }

  /**
   * A reversal of this payment was recorded while it was being applied. Undo
   * what this webhook did before the reversal could see it: the subscription
   * it created and the list item it wrote, unless another payment holds the
   * membership now.
   */
  async function undoReversedPayment(
    did: string,
    createdSubscriptionId: string | undefined,
  ): Promise<void> {
    const subscriber = await deps.db.get(did)
    if (!subscriber) return
    if (
      createdSubscriptionId &&
      createdSubscriptionId !== subscriber.subscriptionId
    ) {
      await deps.mollie.cancelSubscription(
        subscriber.customerId,
        createdSubscriptionId,
      )
    }
    const nowIso = now().toISOString()
    if (
      !subscriber.grantUri || !subscriber.paidUntil ||
      subscriber.paidUntil <= nowIso
    ) {
      await deps.grants.remove(did)
    }
  }

  async function sweep(request: Request): Promise<Response> {
    const supplied = request.headers
      .get('authorization')
      ?.match(/^Bearer\s+(\S+)$/i)?.[1]
    if (!supplied || !(await safeEqual(supplied, deps.config.sweepSecret))) {
      throw new HttpError(401, 'AuthRequired', 'Invalid sweep token')
    }

    const cutoff = new Date(
      now().valueOf() - deps.config.graceDays * DAY_MS,
    ).toISOString()
    const expired = await deps.db.listExpired(cutoff, SWEEP_LIMIT)
    const failures: string[] = []
    let swept = 0
    for (const subscriber of expired) {
      try {
        /*
         * Lapse first, guarded by the paid period: a renewal or a new first
         * payment applied since `listExpired` keeps the row and its item.
         */
        const lapsed = await deps.db.markLapsed({
          did: subscriber.did,
          cutoff,
          now: now().toISOString(),
        })
        if (!lapsed) continue
        await deps.grants.remove(subscriber.did, subscriber.grantRkey)
        swept++
        /*
         * A payment applied between the two steps wrote the same rkey that
         * was just removed. Put it back; a payment still between its list
         * write and its database write is repaired by the next sweep.
         */
        const after = await deps.db.get(subscriber.did)
        if (after?.grantUri && after.paidUntil && after.paidUntil > cutoff) {
          await deps.grants.put(subscriber.did)
        }
      } catch (error) {
        failures.push(subscriber.did)
        console.error('[deco] failed to remove expired membership', {
          did: subscriber.did,
          error,
        })
      }
    }

    let subscriptionsCreated = 0
    const pending = await deps.db.listPendingSubscriptions(SWEEP_LIMIT)
    for (const subscriber of pending) {
      try {
        if (await createPendingSubscription(subscriber)) subscriptionsCreated++
      } catch (error) {
        failures.push(subscriber.did)
        console.error('[deco] failed to create a pending subscription', {
          did: subscriber.did,
          error,
        })
      }
    }

    let orphansRemoved = 0
    let membershipsRestored = 0
    let listComplete = false
    try {
      const result = await reconcileListItems(cutoff)
      orphansRemoved = result.removed
      membershipsRestored = result.restored
      listComplete = result.complete
      for (const did of result.failed) failures.push(did)
    } catch (error) {
      failures.push('list')
      console.error('[deco] failed to list subscriber list items', { error })
    }

    return json({
      swept,
      subscriptionsCreated,
      orphansRemoved,
      membershipsRestored,
      /** False when the issuer's repo had more list items than one sweep reads. */
      listComplete,
      failed: failures.length,
      hasMore: expired.length === SWEEP_LIMIT ||
        pending.length === SWEEP_LIMIT,
    })
  }

  /**
   * Brings the list in line with the database in both directions.
   *
   * Removes service-created list items that no membership row accounts for,
   * for example when the database write after a list write failed for longer
   * than Mollie retries the webhook. Only items with the service's own
   * deterministic rkey for the configured list are considered, so items added
   * by hand, and items in other lists, are never touched.
   *
   * Puts back the item of a paid membership that is missing from the list,
   * for example after an expiry sweep removed it while a payment was between
   * its list write and its database write.
   */
  async function reconcileListItems(
    graceCutoff: string,
  ): Promise<
    { removed: number; restored: number; failed: string[]; complete: boolean }
  > {
    const { items, complete } = await deps.grants.listItems()
    if (!complete) {
      console.warn('[deco] list items not fully read; some orphans remain')
    }
    const listUri = deps.config.subscriberListUri
    const oldEnough = now().valueOf() - ORPHAN_MIN_AGE_MS
    const failed: string[] = []
    let removed = 0
    const candidates: ListItem[] = []
    for (const item of items) {
      if (item.list !== listUri) continue
      if (item.rkey !== await grantRkey(listUri, item.subject)) continue
      const createdAt = Date.parse(item.createdAt ?? '')
      if (!Number.isFinite(createdAt) || createdAt > oldEnough) continue
      candidates.push(item)
    }
    // One query per hundred items rather than one per item.
    const rows = new Map(
      (await deps.db.getMany(candidates.map((item) => item.subject))).map(
        (row) => [row.did, row],
      ),
    )
    for (const item of candidates) {
      const subscriber = rows.get(item.subject)
      // A recorded membership is the expiry sweep's job.
      if (subscriber?.grantUri) continue
      if (subscriber?.paidUntil && subscriber.paidUntil > graceCutoff) {
        continue
      }
      try {
        if (subscriber && await isPayingInMollie(subscriber)) continue
        await deps.grants.remove(item.subject, item.rkey)
        removed++
      } catch (error) {
        failed.push(item.subject)
        console.error('[deco] failed to remove an orphaned list item', {
          did: item.subject,
          error,
        })
      }
    }

    // Absence is only known when the whole list was read.
    let restored = 0
    if (complete) {
      const present = new Set(
        items.filter((item) => item.list === listUri).map((item) => item.rkey),
      )
      for (const member of await deps.db.listMembers(graceCutoff)) {
        if (member.grantRkey && present.has(member.grantRkey)) continue
        try {
          await deps.grants.put(member.did)
          // Ended meanwhile (a reversal or the expiry sweep): take it back.
          const after = await deps.db.get(member.did)
          if (
            !after?.grantUri || !after.paidUntil ||
            after.paidUntil <= graceCutoff
          ) {
            await deps.grants.remove(member.did)
          } else {
            restored++
          }
        } catch (error) {
          failed.push(member.did)
          console.error('[deco] failed to restore a list item', {
            did: member.did,
            error,
          })
        }
      }
    }
    return { removed, restored, failed, complete }
  }

  /**
   * Whether an orphaned list item belongs to someone Mollie is charging, for
   * example after the database was down for longer than Mollie retried the
   * webhook. A paid checkout that was never applied is applied now, which
   * keeps the item; one with a renewing subscription is left for a person to
   * look at rather than removed.
   */
  async function isPayingInMollie(subscriber: Subscriber): Promise<boolean> {
    if (subscriber.checkoutPaymentId) {
      const payment = await deps.mollie.getPayment(
        subscriber.checkoutPaymentId,
      )
      if (payment.status === 'paid' && !isReversed(payment)) {
        await processPayment(payment)
        const after = await deps.db.get(subscriber.did)
        if (after?.grantUri) return true
      }
    }
    /*
     * Only a subscription whose first payment was never applied is a payment
     * the database lost. One whose first payment was applied has had its
     * membership ended by the expiry sweep: Mollie keeps a subscription
     * active after a failed renewal, and that is no reason to keep the mark.
     */
    const renewing: MollieSubscription[] = []
    for (
      const subscription of await ourRenewingSubscriptions(
        subscriber.customerId,
      )
    ) {
      const firstPaymentId = metadataFirstPaymentId(subscription.metadata)
      if (firstPaymentId && await deps.db.hasProcessedPayment(firstPaymentId)) {
        continue
      }
      renewing.push(subscription)
    }
    if (renewing.length > 0) {
      console.error('[deco] list item without a membership, still billed', {
        did: subscriber.did,
        subscriptions: renewing.map((subscription) => subscription.id),
      })
      return true
    }
    return false
  }

  /**
   * Creates the subscription for a first payment whose mandate was still
   * pending when it was paid. Returns whether one was created.
   */
  async function createPendingSubscription(
    subscriber: Subscriber,
  ): Promise<boolean> {
    const paymentId = subscriber.pendingSubscriptionPaymentId!
    const nowIso = now().toISOString()
    const payment = await deps.mollie.getPayment(paymentId)
    // Its reversal webhook may not have been handled yet; do it here.
    if (isReversed(payment)) {
      await reversePayment(payment)
      await deps.db.clearPendingSubscription(subscriber.did, paymentId)
      return false
    }
    const subscriptions = await deps.mollie.listSubscriptions(
      subscriber.customerId,
    )
    const ofPayment = subscriptions.filter((subscription) =>
      metadataFirstPaymentId(subscription.metadata) === paymentId
    )
    /*
     * A sweep that created the subscription and then failed before storing
     * it: store that one, whatever the mandate or the date say now. One that
     * was canceled since is not replaced.
     */
    const created = ofPayment.find((subscription) =>
      RENEWING_STATUSES.has(subscription.status)
    )
    if (!created && ofPayment.length > 0) {
      await deps.db.clearPendingSubscription(subscriber.did, paymentId)
      return false
    }
    let subscriptionId = created?.id
    if (!subscriptionId) {
      // Too late to renew: the paid period ended without a usable mandate.
      if (!subscriber.paidUntil || subscriber.paidUntil <= nowIso) {
        await deps.db.clearPendingSubscription(subscriber.did, paymentId)
        return false
      }
      const mandate = payment.mandateId
        ? await deps.mollie.getMandate(subscriber.customerId, payment.mandateId)
        : null
      if (mandate?.status === 'pending') return false
      if (mandate?.status !== 'valid') {
        await deps.db.clearPendingSubscription(subscriber.did, paymentId)
        return false
      }
      subscriptionId = (await subscriptionForFirstPayment({
        did: subscriber.did,
        customerId: subscriber.customerId,
        paymentId,
        // What the supporter agreed to, even if the price changed since.
        amount: payment.amount,
        paidUntil: subscriber.paidUntil,
        subscriptions,
      })).id
    }
    const stored = await deps.db.setPendingSubscription({
      did: subscriber.did,
      paymentId,
      subscriptionId,
      now: nowIso,
    })
    // Canceled, reversed or replaced meanwhile: do not leave it charging.
    if (!stored) {
      await deps.mollie.cancelSubscription(
        subscriber.customerId,
        subscriptionId,
      )
      return false
    }
    return true
  }

  return async function fetch(request: Request): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }
    const { pathname } = new URL(request.url)

    try {
      if (pathname === '/.well-known/did.json' && request.method === 'GET') {
        return json({
          '@context': ['https://www.w3.org/ns/did/v1'],
          id: deps.config.serviceDid,
        })
      }
      if (pathname === '/xrpc/_health' && request.method === 'GET') {
        return json({ status: 'ok' })
      }
      if (pathname === `/xrpc/${GET_STATUS}` && request.method === 'GET') {
        return await getStatus(request)
      }
      if (
        pathname === `/xrpc/${CREATE_CHECKOUT}` &&
        request.method === 'POST'
      ) {
        return await createCheckout(request)
      }
      if (pathname === `/xrpc/${CANCEL}` && request.method === 'POST') {
        return await cancel(request)
      }
      if (pathname === '/mollie/webhook' && request.method === 'POST') {
        return await webhookPayment(request)
      }
      if (pathname === '/sweep' && request.method === 'GET') {
        return await sweep(request)
      }
      return json({ error: 'NotFound', message: 'Route not found' }, 404)
    } catch (error) {
      if (error instanceof HttpError) {
        return json(
          { error: error.error, message: error.message },
          error.status,
        )
      }
      // Only the caller's own credentials are the caller's problem.
      if (error instanceof CallerAuthError) {
        return json(
          { error: 'AuthRequired', message: 'Authentication failed' },
          error.status,
        )
      }
      /*
       * Anything else is ours, including a 401 or 403 from Mollie or the PDS
       * (a revoked API key or app password), which must show up in the logs.
       */
      console.error('[deco] handler error', error)
      return json(
        { error: 'InternalServerError', message: 'The service failed' },
        500,
      )
    }
  }
}
