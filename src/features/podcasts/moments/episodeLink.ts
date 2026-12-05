/*
 * A comment on an episode is an ordinary post that carries the episode's
 * link, and an episode's comments are every post that carries it, found by
 * searching for the link (as the newsroom does for an article). So the link
 * has to be one exact string per episode, whichever build wrote the post:
 * the search matches a link's path and query to the letter, and ignores
 * what follows a `#`.
 */

/**
 * Where episode links point. One fixed address for every build, so that a
 * comment written on a test build and one written in production are about
 * the same episode.
 */
export const PODCAST_LINK_ORIGIN =
  process.env.EXPO_PUBLIC_PODCAST_LINK_ORIGIN || 'https://mu.social'

const EPISODE_PATH = '/podcasts/episode'

/**
 * The search refuses a question much over 500 characters (Bluesky's at
 * about 512, measured 1 December 2026), and the question is the address.
 */
export const MAX_EPISODE_URL_LENGTH = 480
/** An id longer than this, once encoded, goes into the address as a key. */
const MAX_PLAIN_ID_LENGTH = 120
const KEY_CHARS = '234567abcdefghijklmnopqrstuvwxyz'
const KEY_RE = /^~[2-7a-z]{13}$/

/**
 * An episode's id as its address carries it. Most ids are short and go in as
 * they are. Some feeds use the media file's whole address, tracking prefix
 * and all, and those are stood in for by a short key worked out from them:
 * `~` and 13 letters and digits. The episode's page finds the episode again
 * by working out the same key for each episode in the feed.
 */
export function episodeKey(episodeId: string): string {
  if (KEY_RE.test(episodeId)) return episodeId
  if (encodeURIComponent(episodeId).length <= MAX_PLAIN_ID_LENGTH) {
    return episodeId
  }
  // Two 32-bit hashes of the id (cyrb53's two halves), as 13 base-32 digits.
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < episodeId.length; i++) {
    const ch = episodeId.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  let key = ''
  for (const half of [h1 >>> 0, h2 >>> 0]) {
    let rest = half
    for (let i = 0; i < 7; i++) {
      key += KEY_CHARS[rest % 32]
      rest = Math.floor(rest / 32)
    }
  }
  return `~${key.slice(0, 13)}`
}

/** Whether an episode is the one an address names, by id or by key. */
export function isEpisode(episodeId: string, named: string): boolean {
  return episodeId === named || episodeKey(episodeId) === named
}

/** The one address of an episode: what its comments link to. */
export function episodeUrl(feedUrl: string, episodeId: string): string {
  return `${PODCAST_LINK_ORIGIN}${EPISODE_PATH}?feed=${encodeURIComponent(
    feedUrl,
  )}&id=${encodeURIComponent(episodeKey(episodeId))}`
}

/**
 * Whether an episode can have comments at all: its address has to fit in a
 * search. Only a show with a very long feed address fails this.
 */
export function canComment(feedUrl: string, episodeId: string): boolean {
  return episodeUrl(feedUrl, episodeId).length <= MAX_EPISODE_URL_LENGTH
}

/**
 * An episode's address at a second of it. The time goes after a `#`, which
 * the search ignores, so a post holding only this link is still found among
 * the episode's comments.
 */
export function episodeTimeUrl(
  feedUrl: string,
  episodeId: string,
  seconds: number,
): string {
  return `${episodeUrl(feedUrl, episodeId)}#t=${Math.floor(seconds)}`
}

export type EpisodeLink = {
  feedUrl: string
  /** The episode's id, or the key standing in for a long one. */
  episodeId: string
  /** The episode's one address, without a time. */
  url: string
  seconds?: number
}

/**
 * Reads an episode link, with or without a time. Any host is accepted, so a
 * link written by another build of the app is read too; `url` is always the
 * address this build would give the episode.
 */
export function parseEpisodeUrl(
  value: string | undefined,
): EpisodeLink | undefined {
  if (!value) return undefined
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' || parsed.pathname !== EPISODE_PATH) {
    return undefined
  }
  const feedUrl = parsed.searchParams.get('feed')
  const episodeId = parsed.searchParams.get('id')
  if (!feedUrl || !episodeId || !/^https?:\/\//i.test(feedUrl)) return undefined
  const time =
    /^#t=(\d{1,6})$/.exec(parsed.hash)?.[1] ?? parsed.searchParams.get('t')
  const seconds = time && /^\d{1,6}$/.test(time) ? Number(time) : undefined
  return {
    feedUrl,
    episodeId,
    url: episodeUrl(feedUrl, episodeId),
    ...(seconds !== undefined ? {seconds} : {}),
  }
}

/** Whether a link is to this build's address for some episode. */
export function isPodcastEpisodeUrl(value: string | undefined): boolean {
  return (
    !!value &&
    value.startsWith(`${PODCAST_LINK_ORIGIN}${EPISODE_PATH}?`) &&
    !!parseEpisodeUrl(value)
  )
}
