import {useEffect} from 'react'

import {useAnalyticsOptIn} from '#/state/preferences'
import {useSession} from '#/state/session'
import {posthog} from '#/analytics/posthog'

/**
 * Keeps the PostHog identity in step with the current account: identified by
 * its DID when that account opted in, anonymous otherwise (including signed
 * out).
 */
export function usePostHogIdentity() {
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const optedIn = useAnalyticsOptIn(did)

  useEffect(() => {
    posthog.setIdentity(optedIn ? did : undefined)
  }, [did, optedIn])
}
