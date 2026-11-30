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
 * The account that writes one post per episode for comments to reply to (see
 * `moments/anchor.ts`), as a DID. `EXPO_PUBLIC_PODCAST_ANCHOR_DID`.
 */
export const PODCAST_ANCHOR_DID =
  process.env.EXPO_PUBLIC_PODCAST_ANCHOR_DID || undefined

/**
 * Comments on episodes, linked to a second of them. Needs the player, the
 * comments-on-video feature they are built on
 * (`EXPO_PUBLIC_ENABLE_MEDIA_TIME`), the anchor account, and the proxy, which
 * is what asks that account to write an episode's post.
 */
export const PODCAST_MOMENTS_ENABLED =
  PODCASTS_ENABLED &&
  process.env.EXPO_PUBLIC_ENABLE_MEDIA_TIME === 'true' &&
  !!PODCAST_ANCHOR_DID &&
  !!PODCAST_PROXY_URL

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
