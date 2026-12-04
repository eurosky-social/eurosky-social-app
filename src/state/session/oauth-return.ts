/**
 * Eurosky fork: where a web sign-in comes back to.
 *
 * OAuth leaves the site for the account's hosting provider and returns to the
 * site root (the redirect URI, see config/oauth.ts), so by default whoever
 * signs in or creates an account ends up on the home page whatever page they
 * started from. A page can ask to be returned to instead: it calls
 * `setOAuthReturnPage()`, and a sign-in or sign-up that starts while the
 * visitor is still on that page carries its path through the flow in the
 * OAuth `state` and lands back on it.
 *
 * The `state` given to the OAuth client is kept in the browser (its state
 * store) and handed back by `callback()`; the provider only ever sees the
 * client's own random key, so the path is not sent anywhere.
 *
 * Import-free on purpose: read by the OAuth client and its callback, and
 * written from feature code.
 */

/** Splits what the flow is (sign-up, a handle step-up) from the path. */
const SEPARATOR = '#'

let returnPage: string | undefined

/**
 * A path of this site, and nothing else: one leading slash, so neither
 * another origin (`//host`, `/\host`) nor a scheme can be smuggled in, and
 * no query or fragment, which a page to return to does not need.
 */
export function isSafeReturnPath(path: unknown): path is string {
  return (
    typeof path === 'string' &&
    path.length > 1 &&
    path.length <= 512 &&
    /^\/[^/\\]/.test(path) &&
    // eslint-disable-next-line no-control-regex
    !/[\x00-\x20\\?#]/.test(path)
  )
}

/**
 * Asks that a sign-in started from a page be returned to it, or with
 * `undefined` withdraws the request. The page is named by a piece of its path
 * that no other page has (`/post/<rkey>`), not by the whole path: the path is
 * read when the sign-in starts, so it is the address the visitor is really
 * at, whichever form it takes (a handle or a DID) and however long the
 * navigator took to write it. The request lapses by itself once the visitor
 * is on a page whose path does not have that piece.
 */
export function setOAuthReturnPage(pathPiece: string | undefined): void {
  returnPage = pathPiece || undefined
}

/** The path to return to, if the visitor is still on the page that asked. */
export function currentOAuthReturnPath(): string | undefined {
  if (!returnPage || typeof window === 'undefined') return undefined
  const path = window.location?.pathname
  return isSafeReturnPath(path) && path.includes(returnPage) ? path : undefined
}

/**
 * The OAuth `state` for a flow of the given kind (none for a plain sign-in)
 * that returns to `returnTo`. With no path this is the bare kind, as before.
 */
export function encodeOAuthState(
  kind: string | undefined,
  returnTo: string | undefined,
): string | undefined {
  if (!isSafeReturnPath(returnTo)) return kind
  return `${kind ?? ''}${SEPARATOR}${returnTo}`
}

/** Reads a `state` back. A path that is not safe to go to is dropped. */
export function parseOAuthState(state: string | null | undefined): {
  kind?: string
  returnTo?: string
} {
  if (!state) return {}
  const at = state.indexOf(SEPARATOR)
  if (at === -1) return {kind: state}
  const returnTo = state.slice(at + 1)
  return {
    kind: state.slice(0, at) || undefined,
    returnTo: isSafeReturnPath(returnTo) ? returnTo : undefined,
  }
}
