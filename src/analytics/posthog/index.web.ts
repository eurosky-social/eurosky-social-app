import posthogJs from 'posthog-js'

import {Logger} from '#/logger'
import {buildProps} from '#/analytics/plausible/shared'
import {
  logEventToConsole,
  notifyFlagsLoaded,
  type PostHogClient,
} from '#/analytics/posthog/shared'
import * as env from '#/env'

const logger = Logger.create(Logger.Context.Metric)

let initialized = false

export const posthog: PostHogClient = {
  init() {
    if (initialized) return
    if (!env.POSTHOG_KEY || env.POSTHOG_DEBUG) return
    try {
      posthogJs.init(env.POSTHOG_KEY, {
        api_host: env.POSTHOG_HOST,
        /*
         * Until an account opts in (`setIdentity`), no cookies or storage and
         * no person profiles: a Plausible-like, anonymous setup. Requires
         * cookieless mode to be enabled in the PostHog project settings.
         * PostHog stores the opt-in itself, so an opted-in account is
         * identified from the first event after a reload.
         */
        cookieless_mode: 'on_reject',
        /*
         * With `on_reject`, PostHog holds every event while consent is
         * undecided. Treating undecided as rejected captures those events in
         * cookieless mode instead, without writing a consent record.
         */
        opt_out_capturing_by_default: true,
        person_profiles: 'identified_only',
        /*
         * React Navigation updates the URL via the History API, so this records
         * a pageview on every route change.
         */
        capture_pageview: 'history_change',
        capture_pageleave: true,
        /*
         * Only pageviews and the allowlisted goals, as with Plausible. These
         * would otherwise capture clicks and text.
         */
        autocapture: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        rageclick: false,
        capture_exceptions: false,
        /*
         * Set explicitly: with remote config on (see below), the project
         * settings would otherwise turn on web vitals and network timing.
         */
        capture_performance: false,
        disable_surveys: true,
        /*
         * Session replay is off until `setIdentity` starts it for an account
         * that opted in. Cookieless mode has no session, so anonymous users
         * are never recorded.
         */
        disable_session_recording: true,
        /*
         * Feature flags drive `ax.features`, `app-config` and `live-events`
         * (see `#/analytics/features`). Loading them also fetches the remote
         * config, so everything it could turn on is pinned off here.
         */
        advanced_disable_flags: false,
        /*
         * The recorder is bundled instead (see `startRecording`): our
         * self-hosted PostHog does not serve the versioned script path.
         */
        disable_external_dependency_loading: true,
        session_recording: {
          /*
           * Replays show DMs, drafts and other people's media, so they keep
           * only layout, navigation and clicks: all text and inputs masked,
           * images and video blocked.
           */
          maskAllInputs: true,
          maskTextSelector: '*',
          blockSelector: 'img, video, picture, canvas',
        },
      })
      posthogJs.onFeatureFlags(() => notifyFlagsLoaded())
      initialized = true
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
    if (!initialized) return
    try {
      posthogJs.capture(event, props)
    } catch {
      // best-effort
    }
  },

  setIdentity(did) {
    if (env.POSTHOG_DEBUG) {
      console.info('[posthog] identity', did ?? 'anonymous')
      return
    }
    if (!initialized) return
    try {
      const current = posthogJs._isIdentified()
        ? posthogJs.get_distinct_id()
        : undefined
      if (did !== current) {
        /*
         * Clears the previous identity and the stored opt-in. `reset()`
         * alone leaves a fresh random ID in a cookie and localStorage;
         * clearing the consent afterwards re-applies cookieless mode, which
         * removes them. Opting in must come after both. Recording stops
         * first so none of it carries over to the next identity.
         */
        if (current || posthogJs.has_opted_in_capturing()) {
          posthogJs.stopSessionRecording()
          posthogJs.reset()
          posthogJs.clear_opt_in_out_capturing()
        }
        if (did) {
          posthogJs.opt_in_capturing()
          posthogJs.identify(did)
        }
      }
      /*
       * The opt-in is the only gate: `true` skips the project's sampling and
       * linked-flag rules. Runs after a reload too, when the identity is
       * already in place.
       */
      if (did && env.POSTHOG_SESSION_REPLAY) {
        void startRecording(did)
      }
    } catch (e) {
      logger.warn('PostHog identify failed', {
        safeMessage: e instanceof Error ? e.message : String(e),
      })
    }
  },

  getFlag(key) {
    if (!initialized) return undefined
    try {
      return posthogJs.getFeatureFlag(key, {send_event: false})
    } catch {
      return undefined
    }
  },

  getFlagPayload(key) {
    if (!initialized) return undefined
    try {
      return posthogJs.getFeatureFlagPayload(key) ?? undefined
    } catch {
      return undefined
    }
  },
}

/**
 * Loads the recorder in its own chunk, only for accounts that opted in, then
 * starts recording.
 */
async function startRecording(did: string) {
  try {
    await import('posthog-js/dist/posthog-recorder')
    // The account may have changed or opted out while the chunk loaded.
    if (posthogJs.get_distinct_id() !== did) return
    posthogJs.startSessionRecording(true)
  } catch (e) {
    logger.warn('PostHog session recording failed to start', {
      safeMessage: e instanceof Error ? e.message : String(e),
    })
  }
}
