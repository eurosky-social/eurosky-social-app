import {useSyncExternalStore} from 'react'

import {posthog} from '#/analytics/posthog'
import {getFlagsVersion, subscribeToFlags} from '#/analytics/posthog/shared'

/**
 * Changes whenever PostHog loads feature flags, so a component re-renders and
 * reads them again. Flags load after the first render: there is no persisted
 * cache before an account opts in.
 */
export function useFlagsVersion() {
  return useSyncExternalStore(subscribeToFlags, getFlagsVersion)
}

/**
 * The JSON payload of a PostHog flag, re-read when flags load. `undefined`
 * when the flag is off, missing or has no payload, or PostHog is off.
 */
export function useFlagPayload<T>(key: string): T | undefined {
  useFlagsVersion()
  return posthog.getFlagPayload(key) as T | undefined
}
