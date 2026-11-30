/**
 * Web OAuth callback glue, kept out of App.web.tsx so that file gains only
 * an import + two call lines (minimal upstream merge surface).
 *
 * No dedicated callback route: redirect_uri is the site root, so the
 * provider returns the user to `/` with params, and we finish sign-in at
 * app startup here.
 */
import {type SessionApiContext} from '#/state/session/types'
import {parseOAuthState} from './oauth-return'
import {
  getWebOAuthClient,
  OAUTH_HANDLE_STEPUP_STATE,
  OAUTH_SIGNUP_STATE,
} from './oauth-web-client'

/**
 * The OAuth loopback spec requires an IP-based origin (127.0.0.1), not
 * "localhost". The auth server redirects to 127.0.0.1, but IndexedDB is
 * per-origin, so PKCE state stored under "localhost" is unreachable from
 * "127.0.0.1". Force the origin early so signIn() and the callback share
 * it. No-op in production. Call once at module load.
 */
export function maybeRedirectLoopbackHost(): void {
  if (typeof window === 'undefined') return
  if (window.location.hostname === 'localhost') {
    const url = new URL(window.location.href)
    url.hostname = '127.0.0.1'
    window.location.replace(url.href)
  }
}

function hasOAuthCallbackParams(): boolean {
  if (typeof window === 'undefined') return false
  // Params arrive in the hash fragment (response_mode=fragment) or query.
  const hash = new URLSearchParams(window.location.hash.slice(1))
  const query = new URLSearchParams(window.location.search)
  const params = hash.has('state') ? hash : query
  return params.has('state') && (params.has('code') || params.has('error'))
}

/**
 * If the current URL is an OAuth callback, finish the flow and log the user
 * in. Returns true if it handled a callback (caller should stop its normal
 * resume path), false otherwise.
 */
export async function tryFinishWebOAuthSignIn(
  login: SessionApiContext['login'],
  startOnboarding: () => void,
): Promise<boolean> {
  if (!hasOAuthCallbackParams()) return false
  const client = getWebOAuthClient()
  const result = await client.init()
  if (result?.session) {
    // What the flow was, and the page that asked to be returned to, if any.
    const {kind, returnTo} = parseOAuthState(result.state)
    // A fresh signup (prompt=create) is created on the external PDS page, which
    // never runs our in-app signup wizard - so start onboarding here, the same
    // way that wizard does. Plain sign-ins carry no state and are untouched.
    //
    // Start it BEFORE login() so onboarding is already active the instant the
    // session appears. login() never touches onboarding state ('skip' only fires
    // on logout / account switch), and persisted onboarding defaults to 'Home'
    // (inactive) for a new account - so starting it AFTER login left a gap in
    // which the shell rendered the default home feed for ~1-2s before the wizard.
    //
    // We drive the in-memory onboarding reducer (startOnboarding) rather than
    // only writing persisted state. OnboardingProvider is mounted above the
    // session, so login() never remounts it, and on web persisted.write() does
    // not fire onUpdate listeners in the same tab (its cross-tab BroadcastChannel
    // never echoes back to the sender). A bare write would leave the onboarding
    // context stale and the wizard would not appear until a manual reload. The
    // reducer's 'start' action persists the step itself.
    if (kind === OAUTH_SIGNUP_STATE) {
      startOnboarding()
    }
    // For a handle step-up the DID is unchanged, so login() replaces the
    // existing session in place with the upgraded (identity:handle) tokens.
    await login(
      {
        service: '',
        identifier: '',
        password: '',
        oauthSession: result.session,
      },
      'LoginForm',
    )
    if (kind === OAUTH_HANDLE_STEPUP_STATE) {
      // The redirect lands at the site root; rewrite the path before the
      // navigator reads it so web linking resolves to account settings, where
      // the reopen flag reopens the change-handle dialog.
      window.history.replaceState(null, '', '/settings/account')
    } else {
      // Drop the callback params from the URL. The redirect lands at the site
      // root; a page that asked to be returned to (a tile post a visitor
      // signed in or up from) takes its place before the navigator reads the
      // path, so that page is what opens, after onboarding for a new account.
      window.history.replaceState(
        null,
        '',
        returnTo ?? window.location.pathname,
      )
    }
    return true
  }
  return false
}
