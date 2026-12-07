import {useEffect} from 'react'

import {onAppStateChange} from '#/lib/appState'
import {useAnalytics} from '#/analytics'
import {usePostHogIdentity} from '#/analytics/posthog/useIdentity'

/**
 * Tracks app foreground/background transitions without measuring duration,
 * and keeps the PostHog identity in step with the current account.
 */
export function PassiveAnalytics() {
  const ax = useAnalytics()
  usePostHogIdentity()

  useEffect(() => {
    const sub = onAppStateChange(state => {
      if (state === 'active') {
        ax.metric('state:foreground', {})
      } else {
        ax.metric('state:background', {})
      }
    })
    return () => sub.remove()
  }, [ax])

  return null
}
