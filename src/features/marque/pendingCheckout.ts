/**
 * A domain purchase leaves the app for a hosted payment page, and may leave it
 * again for an OAuth permission step, so the order in flight is kept in
 * localStorage and picked back up when the user returns.
 *
 * Web only. On native the payment page opens in a browser over the app, which
 * keeps its state, so nothing needs to be stored.
 */
import {IS_WEB} from '#/env'

const STORAGE_KEY = 'eurosky.marque.pendingCheckout'
/** Query param Marque appends to the checkout return URL. */
const ORDER_PARAM = 'order'

export type PendingCheckout = {
  orderId: string
  /** Unknown when the order was picked up from the return URL alone. */
  domain?: string
  checkoutUrl?: string
}

function read(): PendingCheckout | null {
  try {
    const value: unknown = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? 'null',
    )
    if (
      value &&
      typeof value === 'object' &&
      'orderId' in value &&
      typeof value.orderId === 'string'
    ) {
      return {
        orderId: value.orderId,
        domain:
          'domain' in value && typeof value.domain === 'string'
            ? value.domain
            : undefined,
        checkoutUrl:
          'checkoutUrl' in value && typeof value.checkoutUrl === 'string'
            ? value.checkoutUrl
            : undefined,
      }
    }
  } catch {}
  return null
}

function write(value: PendingCheckout | null) {
  try {
    if (value) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {}
}

/**
 * Move an order ID from the checkout return URL into storage. The param is
 * taken off the URL so a later reload does not resume a finished purchase.
 */
function adoptOrderFromUrl() {
  const url = new URL(window.location.href)
  const orderId = url.searchParams.get(ORDER_PARAM)
  if (!orderId) return
  const stored = read()
  write(stored?.orderId === orderId ? stored : {orderId})
  url.searchParams.delete(ORDER_PARAM)
  window.history.replaceState(null, '', `${url.pathname}${url.search}`)
}

/** The purchase to resume, if the user left in the middle of one. */
export function getPendingCheckout(): PendingCheckout | null {
  if (!IS_WEB || typeof window === 'undefined') return null
  adoptOrderFromUrl()
  return read()
}

export function setPendingCheckout(value: PendingCheckout) {
  if (!IS_WEB || typeof window === 'undefined') return
  write(value)
}

export function clearPendingCheckout() {
  if (!IS_WEB || typeof window === 'undefined') return
  write(null)
}
