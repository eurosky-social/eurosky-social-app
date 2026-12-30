import {IS_WEB} from '#/env'

/** Whether the page was opened by Mollie's redirect after checkout. */
export function isCheckoutReturn(): boolean {
  return (
    IS_WEB &&
    new URL(window.location.href).searchParams.get('checkout') === 'return'
  )
}

/** Drops the redirect marker, so reloading does not wait again. */
export function clearCheckoutReturn() {
  if (!IS_WEB) return
  const url = new URL(window.location.href)
  url.searchParams.delete('checkout')
  window.history.replaceState(window.history.state, '', url.toString())
}
