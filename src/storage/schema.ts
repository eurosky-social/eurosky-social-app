import {type ID as PolicyUpdate202508} from '#/components/PolicyUpdateOverlay/updates/202508/config'
import {type SessionRecord} from '#/analytics/identifiers/session'
import {type AppViewPreference} from '#/features/appView/types'
import {type AppViewTransferCheckpoint} from '#/features/appViewTransfer/types'
import {type Gif} from '#/features/gifPicker/types'
import {type InviteThemeKey} from '#/features/inviteFriends/themes'
import {type SharedLocation} from '#/features/newsLocation/types'
import {type NewsPreferences} from '#/features/newsPreferences/types'
import {type RecentRead} from '#/features/recentlyRead/types'
import {type Geolocation} from '#/geolocation/types'

/**
 * Data that's specific to the device and does not vary based account
 */
export type Device = {
  /**
   * Formerly managed by StatSig, this is the migrated stable ID for the
   * device, used with our logging and metrics tracking.
   */
  deviceId?: string
  /** Analytics session ID with creation, native lifecycle, or web activity time. */
  analyticsSession?: SessionRecord

  fontScale: '-2' | '-1' | '0' | '1' | '2'
  fontFamily: 'system' | 'theme'
  lastNuxDialog: string | undefined

  /**
   * Geolocation config, fetched from the IP service. This previously did
   * double duty as the "status" for geolocation state, but that has since
   * moved here to the client.
   *
   * @deprecated use `mergedGeolocation` instead
   */
  geolocation?: {
    countryCode: string | undefined
    regionCode: string | undefined
    ageRestrictedGeos: {
      countryCode: string
      regionCode: string | undefined
    }[]
    ageBlockedGeos: {
      countryCode: string
      regionCode: string | undefined
    }[]
  }

  /**
   * The raw response from the geolocation service, if available. We
   * cache this here and update it lazily on session start.
   */
  geolocationServiceResponse?: Geolocation
  /**
   * The GPS-based geolocation, if the user has granted permission.
   */
  deviceGeolocation?: Geolocation
  /**
   * The merged geolocation, combining `geolocationServiceResponse` and
   * `deviceGeolocation`, with preference to `deviceGeolocation`.
   */
  mergedGeolocation?: Geolocation

  trendingBetaEnabled: boolean
  keyboardShortcutsEnabled?: boolean
  devMode: boolean
  demoMode: boolean
  activitySubscriptionsNudged?: boolean
  threadgateNudged?: boolean
  inviteFriendsFollowersPromoDismissed?: boolean
  /**
   * Dismiss state for the policy update feed banner. Device-scoped rather than
   * NUX-backed so dismissing is synchronous and works offline - see
   * `#/components/PolicyUpdateBanner`.
   */
  policyUpdateBannerDismissed?: boolean
  /** Device-wide override for public and authenticated AppView requests. */
  appViewOverride: AppViewPreference | undefined
  /**
   * Whether the trending topics widget was installed the last time we checked,
   * so `trendingWidget:installed` and `trendingWidget:uninstalled` are only
   * logged when that changes.
   */
  trendingWidgetInstalled?: boolean
  pendingOTAUpdate?: {
    attemptedAt: number
    channel: string
    updateId: string
  }
  /**
   * Selected color theme for the Invite Friends QR card.
   */
  inviteFriendsThemeKey?: InviteThemeKey

  /**
   * Policy update overlays. New IDs are required for each new announcement.
   */
  policyUpdateDebugOverride?: boolean
  [PolicyUpdate202508]?: boolean
}

export type Account = {
  searchTermHistory?: string[]
  searchAccountHistory?: string[]

  /**
   * The ISO date string of when this account's birthdate was last updated on
   * this device.
   */
  birthdateLastUpdatedAt?: string

  lastSelectedHomeFeed?: string

  /**
   * Recently selected GIFs in the GIF picker. Most recent first, capped at 20.
   */
  recentGifs?: Gif[]

  /** The latest resumable private-data transfer between AppViews. */
  appViewTransfer?: AppViewTransferCheckpoint

  /**
   * The account's subscribed labeler DIDs, cached from preferences so the
   * `atproto-accept-labelers` header can be configured synchronously at
   * session start, before preferences load. Eventually consistent: rewritten
   * on every preferences fetch (see `saveLabelers` in
   * `#/state/session/moderation`). Until the first fetch lands there is
   * simply no cache entry and initial requests go out without per-account
   * labeler headers.
   */
  labelers?: string[]

  /**
   * The reader's news preferences from onboarding and Today's preferences.
   * Signed in, the account's private `app.bsky.news.prefs` is the source and
   * this is a copy, so Today opens without waiting; signed out, it is the
   * only copy. See `src/features/newsPreferences/README.md`.
   */
  newsPreferences?: NewsPreferences

  /**
   * Where the reader is, as they shared it, for the weather and a suggested
   * place in Mu News. On this device only: never saved to the account. See
   * `src/features/newsLocation`.
   */
  newsLocation?: SharedLocation
  /**
   * The reader removed their location, so it is not found again on its own
   * even while the browser or phone still allows it.
   */
  newsLocationRemoved?: boolean
  /** The reader closed Today's offer to share their location, for good. */
  newsLocationOfferClosed?: boolean

  /**
   * Articles, stories and videos the reader opened in Mu News, newest first,
   * for Recently read on You. On this device only.
   */
  recentlyRead?: RecentRead[]
}
