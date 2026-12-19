/**
 * Eurosky fork: web OAuth client.
 *
 * Dev/loopback -> public client via the turnkey `BrowserOAuthClient`
 * (loopback is public-only by atproto spec; the 2-week cap is accepted in
 * dev). Prod -> CONFIDENTIAL client: base `OAuthClient` with a
 * `private_key_jwt` keyset whose signing is delegated to the stateless
 * assertion Worker (the private key never reaches the browser). Confidential
 * gets unlimited session lifetime + 180-day refresh tokens.
 *
 * `BrowserOAuthClient` cannot be confidential (it hardcodes
 * `keyset: undefined` in its `super()` call), so prod assembles the base
 * `OAuthClient` with our keyset + a fork-owned runtime + IndexedDB stores.
 *
 * Both paths are exposed through one small interface (`signIn`/`callback`/
 * `restore`) so oauth-web-callback.ts and oauth-agent.ts stay untouched.
 */
import {
  OAuthClient,
  type OAuthClientOptions,
  type OAuthSession,
} from '@atproto/oauth-client'
import {
  type AuthorizeOptions,
  BrowserOAuthClient,
} from '@atproto/oauth-client-browser'

import {logger} from '#/logger'
import {
  OAUTH_ASSERTION_URL,
  OAUTH_BASE_URL,
  OAUTH_CLIENT_NAME,
  OAUTH_DECLARED_SCOPE,
  OAUTH_HANDLE_SCOPE,
  OAUTH_PUBLIC_JWKS,
  OAUTH_SCOPE,
  OAUTH_SIGNUP_PDS_HOST,
  OAUTH_STEPUP_SCOPE,
} from '#/config/oauth'
import {createIdentityResolver} from './identity-resolver'
import {describeOAuthError} from './oauth-logging'
import {currentOAuthReturnPath, encodeOAuthState} from './oauth-return'
import {getOAuthUiLocales} from './oauth-ui-locales'
import {
  createEuroskyOAuthRuntime,
  createOAuthSessionStore,
  createOAuthStateStore,
} from './oauthBrowserBackend'
import {createOAuthRemoteKey} from './oauthRemoteKey'

/**
 * The only surface the rest of the app consumes. Both the dev (public) and
 * prod (confidential) clients are normalized to this.
 */
export interface WebOAuthClient {
  signIn(input: string, options?: AuthorizeOptions): Promise<void>
  /**
   * The address `signIn` would go to, for a caller that takes the visitor
   * there itself (another tab). The flow finishes in whichever tab follows it.
   */
  authorize(input: string, options?: AuthorizeOptions): Promise<URL>
  /**
   * Finish an authorization from callback params the caller has already taken
   * off the URL (see oauth-web-callback.ts), so a parallel startup run can
   * never read and replay the same one-time code.
   */
  callback(
    params: URLSearchParams,
  ): Promise<{session: OAuthSession; state?: string | null}>
  restore(sub: string, refresh?: boolean): Promise<OAuthSession>
  /**
   * Revoke the session's tokens at the authorization server and delete the
   * locally stored session. The local delete happens even if the server call
   * fails, so a plain sign-out always clears credentials from this device.
   */
  revoke(sub: string): Promise<void>
}

function isLoopback(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host === '::1'
  )
}

/*
 * Session lifecycle hooks. logger.* feeds the live Sentry transport, so keep
 * PII (DID/sub) and raw error objects out of it (MED-1).
 */
const sessionHooks = {
  onDelete(_sub: string, cause: unknown) {
    logger.warn('oauth: session deleted', describeOAuthError(cause))
  },
  onUpdate(_sub: string) {},
}

// -- Dev / loopback: public BrowserOAuthClient -------------------------------

function createLoopbackClient(): WebOAuthClient {
  // The atproto authorization server uses hardcoded metadata for
  // `http://localhost` client_ids; scope + redirect_uri must be encoded into
  // the client_id query or only the bare "atproto" scope is granted (which
  // breaks appview/chat).
  const port =
    typeof window !== 'undefined' && window.location.port
      ? `:${window.location.port}`
      : ''
  const redirectUri = `http://127.0.0.1${port}/`
  // DECLARE the step-up superset so a step-up can request identity:handle
  // (and the Marque space) in dev; new logins still REQUEST only OAUTH_SCOPE
  // (see signIn below). Mirrors the prod declared-vs-requested split.
  const clientId =
    `http://localhost` +
    `?redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent(OAUTH_STEPUP_SCOPE)}`
  const client = new BrowserOAuthClient({
    clientMetadata: {
      client_id: clientId,
      redirect_uris: [redirectUri],
      scope: OAUTH_STEPUP_SCOPE,
      token_endpoint_auth_method: 'none',
      response_types: ['code'],
      grant_types: ['authorization_code', 'refresh_token'],
      application_type: 'web',
      dpop_bound_access_tokens: true,
    },
    identityResolver: createIdentityResolver(),
    ...sessionHooks,
  })
  return {
    async signIn(input, options) {
      // REQUEST only OAUTH_SCOPE by default even though the metadata DECLARES
      // the wider OAUTH_HANDLE_SCOPE; the step-up overrides via options.scope.
      await client.signIn(input, {
        scope: OAUTH_SCOPE,
        ...getOAuthUiLocales(),
        ...options,
      })
    },
    authorize: (input, options) =>
      client.authorize(input, {
        scope: OAUTH_SCOPE,
        ...getOAuthUiLocales(),
        ...options,
      }),
    callback: params => client.callback(params),
    restore: (sub, refresh) => client.restore(sub, refresh),
    revoke: sub => client.revoke(sub),
  }
}

// -- Prod: confidential base OAuthClient -------------------------------------

/**
 * LOW-3: the metadata object needs an `as unknown as` cast (the library's
 * generated union type is impractical to satisfy by hand), which disables
 * compile-time checking on the most security-sensitive object. Replace that
 * silent hole with a loud, fail-closed runtime assertion - in particular,
 * refuse to ever ship private key material (`d`) in the advertised JWKS.
 */
function assertConfidentialMetadata(m: Record<string, unknown>): void {
  const jwks = m.jwks as {keys?: Array<Record<string, unknown>>} | undefined
  const k0 = jwks?.keys?.[0]
  const fail = (why: string): never => {
    throw new Error(`oauth: refusing to start - bad client metadata: ${why}`)
  }
  if (m.token_endpoint_auth_method !== 'private_key_jwt')
    fail('token_endpoint_auth_method must be private_key_jwt')
  if (m.token_endpoint_auth_signing_alg !== 'ES256')
    fail('signing alg must be ES256')
  if (!jwks || !Array.isArray(jwks.keys) || jwks.keys.length < 1)
    fail('jwks missing')
  if (!k0 || typeof k0.kid !== 'string' || !k0.kid) fail('jwks key missing kid')
  if (k0 && 'd' in k0) fail('PRIVATE key material (d) present in jwks')
  if (m.client_id !== `${OAUTH_BASE_URL}/oauth-client-metadata.json`)
    fail('client_id not on OAUTH_BASE_URL')
  const ru = m.redirect_uris as unknown[] | undefined
  if (!Array.isArray(ru) || ru[0] !== `${OAUTH_BASE_URL}/`)
    fail('redirect_uris not pinned to OAUTH_BASE_URL root')
}

function createConfidentialClient(): WebOAuthClient {
  const metadataObj = {
    client_id: `${OAUTH_BASE_URL}/oauth-client-metadata.json`,
    client_name: OAUTH_CLIENT_NAME,
    client_uri: OAUTH_BASE_URL,
    redirect_uris: [`${OAUTH_BASE_URL}/`],
    // DECLARE the superset (kept in lockstep with the served
    // oauth-client-metadata.json from gen-oauth-metadata.js). New logins
    // REQUEST only OAUTH_SCOPE - see the explicit scope in signIn() below.
    scope: OAUTH_DECLARED_SCOPE,
    token_endpoint_auth_method: 'private_key_jwt',
    token_endpoint_auth_signing_alg: 'ES256',
    response_types: ['code'],
    grant_types: ['authorization_code', 'refresh_token'],
    application_type: 'web',
    dpop_bound_access_tokens: true,
    // Public key only (no `d`); kept identical to the generated static
    // oauth-client-metadata.json by reading the same committed file.
    jwks: OAUTH_PUBLIC_JWKS,
  }
  assertConfidentialMetadata(metadataObj)
  // Cast is unavoidable (huge generated union); the assertion above is the
  // real guard - it has already validated every security-sensitive field.
  const clientMetadata =
    metadataObj as unknown as OAuthClientOptions['clientMetadata']

  const client = new OAuthClient({
    clientMetadata,
    responseMode: 'fragment',
    keyset: [createOAuthRemoteKey(OAUTH_PUBLIC_JWKS.keys[0])],
    identityResolver: createIdentityResolver(),
    runtimeImplementation: createEuroskyOAuthRuntime(),
    stateStore: createOAuthStateStore(),
    sessionStore: createOAuthSessionStore(),
  })

  client.addEventListener('deleted', ({detail: {cause}}) => {
    // No `sub` (DID) - this reaches the live Sentry transport (MED-1).
    // describeOAuthError surfaces kind/oauthError/status so the true first
    // deletion can be told apart from a trailing "another process" read.
    logger.warn('oauth: session deleted', describeOAuthError(cause))
  })

  // REQUEST only OAUTH_SCOPE even though the metadata DECLARES the broader
  // OAUTH_DECLARED_SCOPE. Caller-supplied options may override (e.g. a
  // future handle-scope step-up).
  const authorize = (input: string, options?: AuthorizeOptions) =>
    client.authorize(input, {
      scope: OAUTH_SCOPE,
      ...getOAuthUiLocales(),
      ...options,
    })

  return {
    async signIn(input, options) {
      const url = await authorize(input, options)
      window.location.assign(url.href)
      // Navigation is underway; never resolve so callers don't act further.
      await new Promise<never>(() => {})
    },
    authorize,
    async callback(params) {
      const {session, state} = await client.callback(params)
      return {session, state}
    },
    restore: (sub, refresh) => client.restore(sub, refresh),
    revoke: sub => client.revoke(sub),
  }
}

let assertionUrlChecked = false
function assertConfidentialConfigured(): void {
  if (assertionUrlChecked) return
  assertionUrlChecked = true
  if (!OAUTH_ASSERTION_URL || !/^https:\/\//.test(OAUTH_ASSERTION_URL)) {
    logger.error(
      'oauth: confidential client requires a valid OAUTH_ASSERTION_URL ' +
        '(set EXPO_PUBLIC_OAUTH_ASSERTION_URL to the deployed Worker). ' +
        'Token refresh will fail until this is configured.',
    )
  }
}

function createWebOAuthClient(): WebOAuthClient {
  if (isLoopback()) return createLoopbackClient()
  assertConfidentialConfigured()
  return createConfidentialClient()
}

let WEB_OAUTH_CLIENT: WebOAuthClient | undefined

export function getWebOAuthClient(): WebOAuthClient {
  // Constructed lazily (previously eager at module load). The client builds
  // browser-only stores (IndexedDB) and reads `window`, which do not exist on
  // native. This module is statically imported on native via state/session, but
  // the client is only ever *used* on web, so deferring construction to first
  // use keeps the native import side-effect-free.
  return (WEB_OAUTH_CLIENT ??= createWebOAuthClient())
}

/**
 * Start the "Sign in" flow. Redirects to the user's auth server and does
 * not resolve normally - the callback returns to the site root where
 * App.web.tsx finishes login.
 */
export async function oauthSignIn(handle: string): Promise<void> {
  // A page that asked to be returned to (oauth-return.ts) rides in the state.
  const state = encodeOAuthState(undefined, currentOAuthReturnPath())
  await getWebOAuthClient().signIn(handle.trim(), state ? {state} : undefined)
}

/**
 * Revoke an OAuth session as part of signing out. Best-effort: the underlying
 * client deletes the locally stored session even if the server-side revocation
 * call fails, so credentials are always cleared from this device. Never throws,
 * so it can be fired off during logout without blocking it.
 */
export async function oauthRevoke(sub: string): Promise<void> {
  try {
    await getWebOAuthClient().revoke(sub)
  } catch (e) {
    // No `sub` (DID) in the log - this reaches the live Sentry transport.
    logger.warn('oauth: revoke on sign-out failed', {
      safeMessage: e instanceof Error ? e.message : 'unknown',
    })
  }
}

/**
 * OAuth `state` marker we set on the create-account flow so the callback can
 * tell a fresh signup apart from a plain sign-in (and kick off onboarding,
 * which the external PDS signup page can't do for us).
 */
export const OAUTH_SIGNUP_STATE = 'signup'

/**
 * Start the "Create account" flow: straight to the Eurosky signup PDS with
 * prompt=create. Same callback path as sign-in.
 */
export async function oauthCreateAccount(): Promise<void> {
  await getWebOAuthClient().signIn(
    OAUTH_SIGNUP_PDS_HOST,
    createAccountOptions(),
  )
}

function createAccountOptions(): AuthorizeOptions {
  return {
    prompt: 'create',
    // A page that asked to be returned to (oauth-return.ts) rides in the state.
    state: encodeOAuthState(OAUTH_SIGNUP_STATE, currentOAuthReturnPath()),
  }
}

/**
 * "Create account" in a new tab, for a page the visitor should not lose (a
 * tile they are playing): the signup PDS opens beside it and this tab stays
 * as it is. The new tab finishes the flow and signs in; this one learns of
 * the session the way any second tab does (the persisted session is synced
 * across tabs).
 *
 * The tab has to be opened inside the click, before anything is awaited, or
 * the browser refuses it as a pop-up; its address is only known once the
 * request has been pushed to the PDS, so it opens empty, says where it is
 * going, and is sent on. Where no tab can be opened (an in-app browser), this
 * is the ordinary same-tab flow.
 *
 * Rejects if the flow could not start; the tab is closed again first.
 */
export async function oauthCreateAccountInNewTab(
  waitingMessage: string,
): Promise<void> {
  const tab = window.open('', '_blank')
  if (!tab) return oauthCreateAccount()
  try {
    // The signup page has no business reaching back into this tab.
    tab.opener = null
    tab.document.title = waitingMessage
    tab.document.body.style.cssText =
      'margin:0;min-height:100vh;display:grid;place-items:center;' +
      'font:16px system-ui,sans-serif;color:#666;background:#fafafa'
    tab.document.body.textContent = waitingMessage
  } catch {}
  try {
    const url = await getWebOAuthClient().authorize(
      OAUTH_SIGNUP_PDS_HOST,
      createAccountOptions(),
    )
    tab.location.replace(url.href)
  } catch (e) {
    tab.close()
    throw e
  }
}

/**
 * OAuth `state` marker the handle step-up sets so the callback can tell it
 * apart from a fresh sign-in (replace the session in place, reopen the
 * change-handle UI) rather than treating it as a new login/signup.
 */
export const OAUTH_HANDLE_STEPUP_STATE = 'handle-stepup'

/**
 * localStorage flag set right before a handle step-up redirect and consumed on
 * return, so account settings can reopen the change-handle dialog. Web-only
 * (localStorage); the consumer no-ops elsewhere.
 */
const HANDLE_STEPUP_REOPEN_KEY = '@eurosky/reopen-change-handle'

/**
 * Re-authorize the CURRENT account with the wider handle scope so the user can
 * change their handle. Initial logins request transitional scope only (some
 * PDSes reject transitional + granular together), so this re-runs the
 * authorize flow to add `identity:handle` on demand. The DID is unchanged, so
 * the callback's `login()` replaces the existing session in place with the
 * upgraded tokens.
 *
 * With `marqueSpace`, the same trip also asks for the account's private Marque
 * records, for flows that set a Marque domain as the handle. A PDS without
 * atproto Spaces may refuse that scope outright; unless `requireMarqueSpace`
 * is set, the request is then retried for the handle scope alone, since the
 * handle change is what the user came for.
 *
 * Redirects on success and never resolves (the page is navigating away).
 * Rejects synchronously if the PDS refuses the granular scope (e.g. a PAR
 * `invalid_scope`), so the caller can explain that this server can't do it.
 */
export async function oauthUpgradeForHandle(
  did: string,
  {
    marqueSpace = false,
    requireMarqueSpace = false,
  }: {marqueSpace?: boolean; requireMarqueSpace?: boolean} = {},
): Promise<void> {
  try {
    window.localStorage.setItem(HANDLE_STEPUP_REOPEN_KEY, '1')
  } catch {}
  const authorize = (scope: string) =>
    getWebOAuthClient().signIn(did, {
      scope,
      // An already-approved client is otherwise waved through with its old
      // grant, and the session comes back without the new permission.
      prompt: 'consent',
      state: OAUTH_HANDLE_STEPUP_STATE,
    })
  try {
    if (marqueSpace) {
      try {
        await authorize(OAUTH_STEPUP_SCOPE)
      } catch (e) {
        if (requireMarqueSpace) throw e
        await authorize(OAUTH_HANDLE_SCOPE)
      }
    } else {
      await authorize(OAUTH_HANDLE_SCOPE)
    }
  } catch (e) {
    // No redirect happened; don't leave the reopen flag set.
    try {
      window.localStorage.removeItem(HANDLE_STEPUP_REOPEN_KEY)
    } catch {}
    throw e
  }
}

/**
 * Read-and-clear the "reopen change-handle after step-up" flag. Returns true
 * once, on the first call after a successful step-up return. No-op on native.
 */
export function consumePendingHandleStepUp(): boolean {
  try {
    if (window.localStorage.getItem(HANDLE_STEPUP_REOPEN_KEY) === '1') {
      window.localStorage.removeItem(HANDLE_STEPUP_REOPEN_KEY)
      return true
    }
  } catch {}
  return false
}
