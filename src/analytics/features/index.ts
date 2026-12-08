import {Features} from '#/analytics/features/types'
import {posthog} from '#/analytics/posthog'

export {Features} from '#/analytics/features/types'

/**
 * Checked-in feature policy. A PostHog feature flag with the same key (see
 * `toFlagKey`) overrides an entry once flags have loaded; until then, and
 * when PostHog is off, this is the policy. Reads send no telemetry.
 *
 * Keep ordinary features available and unreleased features disabled. Value
 * settings retain the public rollout's general-user configuration; privileged
 * accounts and beta opt-ins do not override this policy.
 */
const VALUES: Readonly<Record<Features, unknown>> = Object.freeze({
  [Features.IsBskyTeam]: false,
  [Features.DebugFeedContext]: false,
  [Features.ImportContactsOnboardingDisable]: false,
  [Features.ImportContactsSettingsDisable]: false,
  [Features.LiveNowBetaDisable]: false,
  [Features.GroupChatsDisable]: false,
  [Features.ComposerLanguageDetectionEnable]: false,
  [Features.PostGalleryEmbedEnable]: false,
  [Features.PostFeedKnownLikersEnable]: false,
  [Features.PostThreadKnownLikersEnable]: false,
  [Features.FollowSortEnable]: false,
  [Features.FollowingV2Enable]: false,
  [Features.OnboardingInterestsRequiredEnable]: false,
  [Features.ModerationInboxEnable]: false,
  [Features.AtmosphereScreenEnable]: false,
  [Features.ShareDestinationsEnable]: false,
  [Features.PostViewCountsEnable]: false,
  [Features.WebListVirtualizationEnable]: false,
  [Features.StarterPacksConfig]: Object.freeze({limit: 150}),
  [Features.TrendingDiscoverValues]: Object.freeze({
    topics: 5,
    accounts: 15,
    videos: 30,
  }),
  [Features.TrendingExploreTopicsCountValue]: 10,
})

/**
 * PostHog flag keys allow letters, digits, `_` and `-`, so the `:` separators
 * become `-`: `moderation_inbox:enable` is the flag `moderation_inbox-enable`.
 */
export function toFlagKey(feature: Features): string {
  return feature.replace(/:/g, '-')
}

/**
 * A PostHog flag decides when it exists for this user: off is `false`, on or
 * any variant is `true`. Otherwise the checked-in policy applies, and unknown
 * keys fail closed, including any stale upstream keys.
 */
function enabled(feature: Features): boolean {
  const flag = posthog.getFlag(toFlagKey(feature))
  if (flag !== undefined) return flag !== false
  return Object.hasOwn(VALUES, feature) && VALUES[feature] === true
}

/**
 * A setting from the PostHog flag's JSON payload, when the flag is on and has
 * one; otherwise the checked-in setting, or the caller's fallback for an
 * unknown key.
 */
function getValue<T>(feature: Features, defaultValue: T): T {
  const payload = posthog.getFlagPayload(toFlagKey(feature))
  if (payload !== undefined && payload !== null) return payload as T
  return Object.hasOwn(VALUES, feature) ? (VALUES[feature] as T) : defaultValue
}

export const features = Object.freeze({...Features, enabled, getValue})
