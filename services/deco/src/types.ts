export type SubscriberStatus = 'pending' | 'active' | 'canceling' | 'lapsed'

export type Subscriber = {
  did: string
  customerId: string
  subscriptionId?: string
  /** When the stored subscription was canceled. Lapse does not change it. */
  subscriptionCanceledAt?: string
  /** The first payment that started the current billing agreement. */
  agreementPaymentId?: string
  /**
   * A paid first payment whose mandate was still pending. The sweep creates
   * its subscription once the mandate is valid.
   */
  pendingSubscriptionPaymentId?: string
  checkoutNonce?: string
  checkoutPaymentId?: string
  checkoutUrl?: string
  paidUntil?: string
  grantRkey?: string
  grantUri?: string
  status: SubscriberStatus
  createdAt: string
  updatedAt: string
}

export type PaidPayment = {
  paymentId: string
  /** A first payment replaces the stored subscription; a recurring one keeps it. */
  isFirst: boolean
  did: string
  customerId: string
  subscriptionId?: string
  /**
   * When the first payment's subscription was found already canceled (for
   * example in the dashboard before a webhook retry). Unset: it renews.
   */
  subscriptionCanceledAt?: string
  pendingSubscriptionPaymentId?: string
  paidUntil: string
  grantRkey: string
  grantUri: string
  paidAt: string
}

export interface DecoDb {
  get(did: string): Promise<Subscriber | null>
  getByCustomerId(customerId: string): Promise<Subscriber | null>
  /** The rows of several DIDs at once; missing ones are left out. */
  getMany(dids: string[]): Promise<Subscriber[]>
  hasProcessedPayment(paymentId: string): Promise<boolean>
  /** Whether a chargeback or full refund of the payment was fully handled. */
  hasReversal(paymentId: string): Promise<boolean>
  /**
   * Records a chargeback or full refund before acting on it. From then on
   * `applyPaidPayment` refuses the payment, so a racing "paid" webhook cannot
   * grant it. The reversal stays unhandled until `applyReversal`.
   */
  recordReversal(args: {
    paymentId: string
    did: string
    now: string
  }): Promise<void>
  /**
   * Marks a recorded reversal handled. `endMembership` ends the paid period
   * now and clears the list item; `cancelStored` marks the stored
   * subscription canceled.
   */
  applyReversal(args: {
    paymentId: string
    did: string
    now: string
    endMembership: boolean
    cancelStored: boolean
  }): Promise<void>
  putCustomer(did: string, customerId: string, now: string): Promise<Subscriber>
  /**
   * Starts a checkout attempt with `nonce` unless one is already started or
   * the paid period runs past `now`. Concurrent calls collapse onto the
   * nonce stored first; read it back with `get`.
   */
  beginCheckout(args: {
    did: string
    customerId: string
    nonce: string
    now: string
  }): Promise<void>
  /** Stores the payment of the checkout attempt `nonce`, if still current. */
  setPendingCheckout(args: {
    did: string
    nonce: string
    paymentId: string
    checkoutUrl: string
    now: string
  }): Promise<void>
  /** Drops the checkout of `paymentId`, if it is still the stored one. */
  clearCheckout(did: string, paymentId: string, now: string): Promise<void>
  /**
   * Applies a paid payment. Returns false, changing nothing, when the payment
   * has a recorded reversal.
   */
  applyPaidPayment(payment: PaidPayment): Promise<boolean>
  markCanceled(args: {
    did: string
    subscriptionId: string | null
    now: string
  }): Promise<void>
  /**
   * Ends a membership whose paid period ended on or before `cutoff`. Returns
   * false, changing nothing, when the row was paid again meanwhile.
   */
  markLapsed(
    args: { did: string; cutoff: string; now: string },
  ): Promise<boolean>
  listExpired(cutoff: string, limit: number): Promise<Subscriber[]>
  /** Rows with a list item whose paid period runs past `cutoff`. */
  listMembers(cutoff: string): Promise<Subscriber[]>
  listPendingSubscriptions(limit: number): Promise<Subscriber[]>
  /**
   * Stores the subscription created for a pending first payment. Returns
   * false, storing nothing, when that payment is no longer pending or has a
   * recorded reversal; true when this subscription is already stored.
   */
  setPendingSubscription(args: {
    did: string
    paymentId: string
    subscriptionId: string
    now: string
  }): Promise<boolean>
  clearPendingSubscription(did: string, paymentId: string): Promise<void>
}

export type MollieLink = { href: string }

export type MolliePayment = {
  id: string
  status: string
  sequenceType?: 'oneoff' | 'first' | 'recurring'
  customerId?: string
  subscriptionId?: string
  mandateId?: string
  createdAt: string
  paidAt?: string
  amount: { currency: string; value: string }
  amountChargedBack?: { currency: string; value: string }
  amountRefunded?: { currency: string; value: string }
  metadata?: unknown
  _links?: { checkout?: MollieLink }
}

export type MollieSubscription = {
  id: string
  status: 'pending' | 'active' | 'canceled' | 'suspended' | 'completed'
  amount: { currency: string; value: string }
  /** For example `1 month` or `12 months`. */
  interval?: string
  metadata?: unknown
}

export type MollieMandate = {
  id: string
  status: 'valid' | 'pending' | 'invalid'
}

export interface MollieClient {
  createCustomer(did: string, idempotencyKey: string): Promise<{ id: string }>
  createFirstPayment(args: {
    did: string
    customerId: string
    idempotencyKey: string
  }): Promise<MolliePayment>
  getPayment(id: string): Promise<MolliePayment>
  getMandate(customerId: string, mandateId: string): Promise<MollieMandate>
  listSubscriptions(customerId: string): Promise<MollieSubscription[]>
  /** Null when Mollie no longer has it. */
  getSubscription(
    customerId: string,
    subscriptionId: string,
  ): Promise<MollieSubscription | null>
  createSubscription(args: {
    did: string
    customerId: string
    /** What the supporter agreed to: the amount of their first payment. */
    amount: { currency: string; value: string }
    firstPaymentId: string
    startDate: string
    idempotencyKey: string
  }): Promise<{ id: string }>
  cancelSubscription(customerId: string, subscriptionId: string): Promise<void>
  /** The most recent payments of a subscription. */
  listSubscriptionPayments(
    customerId: string,
    subscriptionId: string,
  ): Promise<MolliePayment[]>
}

/** An `app.bsky.graph.listitem` record in the issuer's repo. */
export type ListItem = {
  rkey: string
  subject: string
  list: string
  createdAt?: string
}

export interface GrantClient {
  put(subjectDid: string): Promise<{ rkey: string; uri: string }>
  remove(subjectDid: string, rkey?: string): Promise<void>
  /**
   * Every list item in the issuer's repo, in any list. `complete` is false
   * when there were more pages than the client reads in one go.
   */
  listItems(): Promise<{ items: ListItem[]; complete: boolean }>
}

/** The caller's service-auth token was missing or invalid. */
export class CallerAuthError extends Error {
  constructor(message: string, public status: 401 | 403 = 401) {
    super(message)
  }
}

export interface CallerVerifier {
  /** The caller's DID. Throws `CallerAuthError` for a bad token. */
  verify(request: Request, lxm: string): Promise<string>
}
