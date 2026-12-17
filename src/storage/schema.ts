import {type PolicyAgreement} from '#/components/PolicyUpdateBanner/config'
import {type ID as PolicyUpdate202508} from '#/components/PolicyUpdateOverlay/updates/202508/config'
import {type SessionRecord} from '#/analytics/identifiers/session'
import {type AppViewPreference} from '#/features/appView/types'
import {type AppViewTransferCheckpoint} from '#/features/appViewTransfer/types'
import {type Gif} from '#/features/gifPicker/types'
import {type InviteThemeKey} from '#/features/inviteFriends/themes'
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
   * EUROSKY: the visitor closed the invitation shown beside a tile to someone
   * who is signed out - see `#/features/tiles/components/TileInvite`.
   */
  tileInviteDismissed?: boolean
  /**
   * EUROSKY: tiles were paused the last time this device read the tiles
   * policy, with the message that went with it. Kept so that a start with
   * the policy out of reach stays paused - see `#/features/tiles/policy`.
   * Absent whenever tiles were last known to play.
   */
  tilesPaused?: {message?: string}
  /**
   * EUROSKY: when each tile was last opened on this device, in milliseconds,
   * by the tile's at-URI. What the Minis tab orders the installed ones by -
   * see `#/features/tiles/recent`.
   */
  tilesOpened?: Record<string, number>
  /**
   * EUROSKY: the name and icon each installed tile had when its record was
   * last read, by at-URI, so that the Minis tab can show it before its
   * author's PDS has answered - see `#/features/tiles/looks`.
   */
  tilesLooks?: Record<
    string,
    {name: string; icon?: {url: string; svg: boolean}}
  >
  /**
   * EUROSKY: the minis pinned to the right column of a wide window, in the
   * order they are shown: a tile by its at-URI, an official mini as
   * `official:<id>` - see `#/features/tiles/pinned`.
   */
  pinnedTiles?: string[]
  /**
   * EUROSKY: the official minis (Journeys, Weather and so on) someone has
   * added to their own, by id - see `#/features/tiles/officialAdded`.
   */
  addedOfficialMinis?: string[]
  /**
   * EUROSKY: the parts of the right column someone has put away on this
   * device - see `#/view/shell/desktop/columnParts`.
   */
  rightColumnHidden?: string[]
  /**
   * The version of the policies whose feed banner was last dismissed.
   * Device-scoped rather than NUX-backed so dismissing is synchronous and works
   * offline - see `#/components/PolicyUpdateBanner`.
   */
  policyUpdateBannerDismissedVersion?: string
  /**
   * EUROSKY: who has agreed to a version of the Privacy Policy and Terms before
   * it took effect for everyone, by account DID - see
   * `#/components/PolicyUpdateBanner/agreement`.
   */
  policyAgreements?: Record<string, PolicyAgreement>
  /** Device-wide override for public and authenticated AppView requests. */
  appViewOverride: AppViewPreference | undefined
  /** Device-wide image CDN base URL, replacing the build default. */
  imageCdnOverride?: string
  /**
   * AppView temporarily used instead of the preferred one while that one is
   * failing. Cleared once the preferred AppView answers again.
   */
  appViewFailover?: AppViewPreference
  /**
   * Per account DID, the AppView this device's push token was last registered
   * with, so a switch of AppView can unregister it at the old one.
   */
  pushAppViews?: Record<string, string>
  /**
   * When the logged-out "get the app" QR card was last dismissed (ms since
   * epoch). The card stays hidden for a while after this.
   */
  appQrCardDismissedAt?: number
  /**
   * Whether `appQrCard:install` was already logged for this install, so it's
   * only sent once (Android).
   */
  appQrCardInstallLogged?: boolean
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
   * Whether the share sheet last found any recent chats to show. Read when the
   * sheet opens, so an account without chats doesn't get a grid of
   * placeholders that then collapses. Unset until the sheet has loaded chats
   * once.
   */
  shareSheetHasChats?: boolean
}
