import {
  convertBskyAppUrlIfNeeded,
  isBskyCustomFeedUrl,
  makeRecordUri,
} from '#/lib/strings/url-helpers'

/**
 * The feed generator URI a live event links to, or `undefined` when its URL is
 * not an app feed link with a valid handle or DID and record key.
 */
export function getLiveEventFeedUri(url: string): string | undefined {
  if (!isBskyCustomFeedUrl(url)) return undefined
  try {
    const uri = convertBskyAppUrlIfNeeded(url)
    const [_0, did, _1, rkey] = uri.split('/').filter(Boolean)
    return makeRecordUri(did, 'app.bsky.feed.generator', rkey)
  } catch {
    return undefined
  }
}
