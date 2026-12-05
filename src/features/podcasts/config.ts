import {IS_WEB} from '#/env'
import {type PodcastSettings} from './types'

/**
 * Build-level switch for the podcast player. Off unless the build sets
 * `EXPO_PUBLIC_ENABLE_PODCASTS=true`.
 */
export const PODCASTS_ENABLED =
  process.env.EXPO_PUBLIC_ENABLE_PODCASTS === 'true'

/** Default origin of the local dev proxy (`node services/podcasts/dev-proxy.mjs`). */
const DEV_PROXY_URL = 'http://localhost:8789'

/**
 * Most podcast feeds send no CORS headers, so a web build cannot read them
 * directly. Point EXPO_PUBLIC_PODCAST_PROXY_URL at the feed passthrough (see
 * services/podcasts/). Native can read feeds directly, so the proxy is optional
 * there; with it set, native goes through it too and publishers see the proxy
 * rather than the listener when a feed is read. Audio never goes through it.
 */
export const PODCAST_PROXY_URL =
  process.env.EXPO_PUBLIC_PODCAST_PROXY_URL ||
  (__DEV__ && IS_WEB ? DEV_PROXY_URL : '')

/**
 * Comments on episodes, linked to a second of them (see `moments/`). Off
 * unless the build sets `EXPO_PUBLIC_ENABLE_PODCAST_COMMENTS=true`, on top of
 * the player and the comments-on-video feature they share code with
 * (`EXPO_PUBLIC_ENABLE_MEDIA_TIME`).
 *
 * A switch of their own, because a comment is a public post that links to
 * the episode's page on mu.social: the player can go out to an environment
 * before that page is live, and comments should not.
 */
export const PODCAST_MOMENTS_ENABLED =
  PODCASTS_ENABLED &&
  process.env.EXPO_PUBLIC_ENABLE_MEDIA_TIME === 'true' &&
  process.env.EXPO_PUBLIC_ENABLE_PODCAST_COMMENTS === 'true'

/** Wrap a feed address in the proxy when one is configured. */
export function buildFeedFetchUrl(feedUrl: string): string {
  return PODCAST_PROXY_URL
    ? `${PODCAST_PROXY_URL}?url=${encodeURIComponent(feedUrl)}`
    : feedUrl
}

export const DEFAULT_SETTINGS: PodcastSettings = {
  playbackRate: 1,
  skipBackSeconds: 15,
  skipForwardSeconds: 30,
  continuous: true,
  consented: false,
}

export const PLAYBACK_RATES = [0.8, 1, 1.2, 1.5, 1.75, 2]
export const SKIP_BACK_OPTIONS = [10, 15, 30]
export const SKIP_FORWARD_OPTIONS = [15, 30, 60]
/** Minutes. */
export const SLEEP_TIMER_OPTIONS = [15, 30, 45, 60]

/** Episodes read from one feed, newest first. Long-running shows have thousands. */
export const MAX_EPISODES = 150
/** Episodes kept in the listening history. */
export const MAX_RECENT = 30
/** Episodes whose position is remembered. The oldest are dropped past this. */
export const MAX_PROGRESS = 600
/** An episode this close to its end counts as played, in seconds. */
export const PLAYED_TAIL_SECONDS = 30
