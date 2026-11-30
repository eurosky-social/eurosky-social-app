import {PODCAST_ANCHOR_DID} from '../config'

/*
 * Comments on an episode are replies to a post, and an episode is not a post.
 * So each episode gets one: its anchor, written by an account mu runs, the
 * first time someone comments. The anchor's record key is worked out from the
 * show's feed address and the episode's id, so every app and the service
 * that writes anchors agree on where an episode's post is, or would be,
 * without anything keeping a list.
 *
 * `services/podcasts` holds the same sums in plain JavaScript. Change both.
 */

/**
 * Key of the extra field on an anchor's `app.bsky.feed.post` record that
 * names its episode: `{feedUrl, guid, title, showTitle}`.
 */
export const EPISODE_FIELD = 'network.eurosky.podcastEpisode'

const POST_COLLECTION = 'app.bsky.feed.post'
const TID_CHARS = '234567abcdefghijklmnopqrstuvwxyz'
/** 1 January 2024, in microseconds: where the made-up record keys start. */
const TID_BASE_MICROS = 1704067200000000

/** Two 32-bit hashes of a string (cyrb53's two halves). */
function hashPair(text: string): [number, number] {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return [h1 >>> 0, h2 >>> 0]
}

function base32(value: number, length: number): string {
  let out = ''
  let rest = value
  for (let i = 0; i < length; i++) {
    out = TID_CHARS[rest % 32] + out
    rest = Math.floor(rest / 32)
  }
  return out
}

/**
 * The record key of an episode's anchor post. Post keys are TIDs, a time and
 * a clock id, so the hash is dressed as one: a moment within about a year of
 * the start of 2024, and ten more bits as the clock id.
 */
export function episodeAnchorRkey(feedUrl: string, episodeId: string): string {
  const [h1, h2] = hashPair(`${feedUrl}\n${episodeId}`)
  const micros = TID_BASE_MICROS + (h1 % 8192) * 4294967296 + h2
  const clockId = (h1 >>> 13) & 1023
  return base32(micros, 11) + base32(clockId, 2)
}

/** Where an episode's anchor post is, or would be once someone comments. */
export function episodeAnchorUri(
  feedUrl: string,
  episodeId: string,
): string | undefined {
  if (!PODCAST_ANCHOR_DID) return undefined
  return anchorUriFromRkey(episodeAnchorRkey(feedUrl, episodeId))
}

export function anchorUriFromRkey(rkey: string): string | undefined {
  if (!PODCAST_ANCHOR_DID) return undefined
  return `at://${PODCAST_ANCHOR_DID}/${POST_COLLECTION}/${rkey}`
}

/** Whether a post is one of the anchor account's episode posts. */
export function isPodcastAnchorUri(uri: string | undefined): boolean {
  return (
    !!PODCAST_ANCHOR_DID &&
    !!uri &&
    uri.startsWith(`at://${PODCAST_ANCHOR_DID}/${POST_COLLECTION}/`)
  )
}

/** The record key of an anchor post, from its address. */
export function anchorRkey(uri: string): string | undefined {
  return isPodcastAnchorUri(uri) ? uri.split('/').pop() : undefined
}

export type EpisodeRef = {feedUrl: string; guid: string}

/** Which episode an anchor's record says it is for. */
export function readEpisodeRef(record: unknown): EpisodeRef | undefined {
  const field = (record as Record<string, unknown> | null | undefined)?.[
    EPISODE_FIELD
  ] as Record<string, unknown> | null | undefined
  if (
    !field ||
    typeof field.feedUrl !== 'string' ||
    typeof field.guid !== 'string' ||
    !/^https?:\/\//i.test(field.feedUrl) ||
    !field.guid
  ) {
    return undefined
  }
  return {feedUrl: field.feedUrl, guid: field.guid}
}
