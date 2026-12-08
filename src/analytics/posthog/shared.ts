import {type MetricMetadata} from '#/analytics/metadata'
import {type Metrics} from '#/analytics/metrics'
import {
  type APPVIEW_SHADOW_EVENTS,
  PLAUSIBLE_GOALS,
} from '#/analytics/plausible/shared'

/**
 * Platform-agnostic PostHog sink, meant to replace Plausible. It runs beside
 * Plausible for now, with the same sanitized props (see
 * `#/analytics/plausible/shared`) but a longer allowlist, `POSTHOG_EVENTS`. `index.web.ts` uses `posthog-js` and
 * auto-captures pageviews; `index.ts` uses `posthog-react-native`.
 *
 * By default both run without cookies or persisted identifiers and never
 * identify the user, matching Plausible's privacy model. The web sink uses
 * cookieless mode, which must also be enabled in the PostHog project settings
 * or its events are dropped. An account that opts in (Settings > Privacy and
 * Security) is identified by its DID instead; see `setIdentity`.
 */
export type PostHogEvent =
  | keyof Metrics
  | (typeof APPVIEW_SHADOW_EVENTS)[keyof typeof APPVIEW_SHADOW_EVENTS]

export interface PostHogClient {
  /**
   * Initialize the sink. Safe to call when disabled (no key configured) and
   * safe to call more than once.
   */
  init(): void
  /**
   * Forward an allowlisted metric or explicit operational event to PostHog.
   * The payload is sanitized into low-cardinality string props first.
   */
  track(
    event: PostHogEvent,
    payload: Record<string, unknown>,
    metadata?: Partial<MetricMetadata>,
  ): void
  /**
   * Identify the current account by its DID, or go back to anonymous tracking
   * when `did` is undefined (signed out, or the account did not opt in). Only
   * pass a DID for an account that opted in. Safe to call repeatedly with the
   * same value.
   */
  setIdentity(did: string | undefined): void
  /**
   * A feature flag's value for this user: `true`/`false`, a variant name, or
   * `undefined` when the flag does not exist, is inactive, or flags have not
   * loaded yet (or PostHog is off). Never sends `$feature_flag_called`.
   */
  getFlag(key: string): boolean | string | undefined
  /** The JSON payload of a flag's matched value, if any. */
  getFlagPayload(key: string): unknown
}

let flagsVersion = 0
const flagsListeners = new Set<() => void>()

/** Called by the sinks whenever PostHog loads or reloads feature flags. */
export function notifyFlagsLoaded() {
  flagsVersion++
  for (const listener of flagsListeners) listener()
}

/** Subscribe to flag loads, for `useSyncExternalStore`. */
export function subscribeToFlags(listener: () => void) {
  flagsListeners.add(listener)
  return () => {
    flagsListeners.delete(listener)
  }
}

/** Increments on every flag load, for `useSyncExternalStore`. */
export function getFlagsVersion() {
  return flagsVersion
}

/**
 * Debug helper used by both sinks when `POSTHOG_DEBUG` is enabled. Prints the
 * event that would be sent, with its sanitized props, and sends nothing.
 */
export function logEventToConsole(name: string, props: Record<string, string>) {
  console.info('[posthog]', name, props)
}

/**
 * Events forwarded to PostHog: Plausible's goals plus funnels, engagement and
 * health events that PostHog's funnels and retention views can use. Everything
 * else stays out, notably high-volume impression/"seen" events, performance
 * metrics, `router:navigate` (duplicates `$pageview`) and events of features
 * mu does not ship. Props still go through `buildProps`, so identity and
 * high-cardinality keys are dropped; check any new free-form string prop
 * before adding an event here.
 */
export const POSTHOG_EVENTS: ReadonlySet<keyof Metrics> = new Set<
  keyof Metrics
>([
  ...PLAUSIBLE_GOALS,

  // Signup, sign-in and onboarding funnels
  'splash:signInPressed',
  'splash:createAccountPressed',
  'welcomeModal:presented',
  'welcomeModal:signupClicked',
  'welcomeModal:signinClicked',
  'welcomeModal:exploreClicked',
  'welcomeModal:dismissed',
  'account:create:begin',
  'account:loggedOut',
  'signup:nextPressed',
  'signup:backPressed',
  'signup:createAccountFailure',
  'signup:fieldError',
  'signup:captchaSuccess',
  'signup:captchaFailure',
  'signup:handleTaken',
  'signin:hostingProviderPressed',
  'signin:hostingProviderFailedResolution',
  'signin:forgotPasswordPressed',
  'signin:passwordResetSuccess',
  'signin:passwordResetFailure',
  'onboarding:interests:nextPressed',
  'onboarding:suggestedAccounts:nextPressed',
  'onboarding:suggestedAccounts:followAllPressed',
  'onboarding:followingFeed:nextPressed',
  'onboarding:algoFeeds:nextPressed',
  'onboarding:topicalFeeds:nextPressed',
  'onboarding:moderation:nextPressed',
  'onboarding:profile:nextPressed',
  'onboarding:valueProp:stepOne:nextPressed',
  'onboarding:valueProp:stepTwo:nextPressed',
  'onboarding:valueProp:skipPressed',
  'ageAssurance:initDialogOpen',
  'ageAssurance:initDialogSubmit',
  'ageAssurance:initDialogError',
  'ageAssurance:redirectDialogSuccess',
  'ageAssurance:redirectDialogFail',
  'ageAssurance:appealDialogSubmit',
  'ageAssurance:noAccessScreen:shown',

  // Core engagement
  'post:like',
  'post:repost',
  'post:clickReply',
  'post:clickQuotePost',
  'post:bookmark',
  'post:pin',
  'post:share',
  'share:press:copyLink',
  'share:press:nativeShare',
  'share:press:embed',
  'share:press:platform',
  'share:dm:send',
  'profile:unfollow',
  'profile:block',
  'profile:mute',
  'suggestedUser:follow',
  'chat:open',
  'groupchat:create',
  'groupchat:message:send',
  'feed:save',
  'feed:pin',
  'feed:like',
  'feed:refresh',
  'home:feedDisplayed',
  'search:result:press',
  'starterPack:opened',
  'starterPack:followAll',
  'draft:save',
  'draft:post',

  // Health and trust
  'video:playback:failed',
  'video:upload:compressFailed',
  'video:upload:uploadFailed',
  'video:upload:processingFailed',
  'video:upload:published',
  'reportDialog:open',
  'reportDialog:success',
  'reportDialog:failure',
  'moderation:subscribedToLabeler',
  'moderation:changeLabelPreference',
  'notifications:openApp',
  'state:foreground',
])
