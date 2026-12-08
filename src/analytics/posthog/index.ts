import {PostHog} from 'posthog-react-native'

import {Logger} from '#/logger'
import {buildProps} from '#/analytics/plausible/shared'
import {
  logEventToConsole,
  notifyFlagsLoaded,
  type PostHogClient,
} from '#/analytics/posthog/shared'
import * as env from '#/env'

const logger = Logger.create(Logger.Context.Metric)

let client: PostHog | undefined
let identifiedDid: string | undefined

export const posthog: PostHogClient = {
  init() {
    if (client) return
    if (!env.POSTHOG_KEY || env.POSTHOG_DEBUG) return
    try {
      client = new PostHog(env.POSTHOG_KEY, {
        host: env.POSTHOG_HOST,
        /*
         * Nothing persisted on the device and no person profiles until an
         * account opts in: every launch starts anonymous, matching the web
         * sink's cookieless setup. `setIdentity` identifies opted-in accounts
         * again on each launch.
         */
        persistence: 'memory',
        personProfiles: 'identified_only',
        captureAppLifecycleEvents: false,
        enableSessionReplay: false,
        disableSurveys: true,
        disableRemoteConfig: true,
        /*
         * Feature flags drive `ax.features`, `app-config` and `live-events`
         * (see `#/analytics/features`). Reading them sends no events.
         */
        preloadFeatureFlags: true,
        sendFeatureFlagEvent: false,
      })
      client.onFeatureFlags(() => notifyFlagsLoaded())
    } catch (e) {
      logger.warn('PostHog init failed', {
        safeMessage: e instanceof Error ? e.message : String(e),
      })
    }
  },

  track(event, payload, metadata) {
    const props = buildProps(payload, metadata)
    if (env.POSTHOG_DEBUG) {
      logEventToConsole(event, props)
      return
    }
    if (!client) return
    try {
      client.capture(event, props)
    } catch {
      // best-effort
    }
  },

  setIdentity(did) {
    if (env.POSTHOG_DEBUG) {
      console.info('[posthog] identity', did ?? 'anonymous')
      return
    }
    if (!client || did === identifiedDid) return
    try {
      if (identifiedDid) client.reset()
      if (did) client.identify(did)
      identifiedDid = did
    } catch (e) {
      logger.warn('PostHog identify failed', {
        safeMessage: e instanceof Error ? e.message : String(e),
      })
    }
  },

  getFlag(key) {
    if (!client) return undefined
    try {
      return client.getFeatureFlag(key, {sendEvent: false})
    } catch {
      return undefined
    }
  },

  getFlagPayload(key) {
    if (!client) return undefined
    try {
      return client.getFeatureFlagPayload(key) ?? undefined
    } catch {
      return undefined
    }
  },
}
