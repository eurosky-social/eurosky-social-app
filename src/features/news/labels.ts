import {type Client, type DidString} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'

import {createServiceClient} from '#/lib/lexClient'
import {
  BLUESKY_PROXY_DID,
  ENABLE_NEWS_TOPICS,
  NEWS_TOPICS_LABELER_DID,
} from '#/env'
import {APP_VIEW_PRESETS, getAppViewDid} from '#/features/appView/config'
import {app, type com} from '#/lexicons'

/**
 * The build's news topics labeler (`EXPO_PUBLIC_NEWS_TOPICS_LABELER_DID`). The
 * news section applies it by default, whether or not the viewer subscribes to
 * it. Empty when the build names none; every use is behind
 * `ENABLE_NEWS_TOPICS`.
 */
export const NEWS_LABELER_DID = (NEWS_TOPICS_LABELER_DID ?? '') as DidString

/**
 * The Eurosky appview, which indexes the news labeler. Bluesky's, the app's
 * default, does not, so for its readers the labels are read from here.
 */
const EUROSKY_APPVIEW = APP_VIEW_PRESETS.find(
  preset => preset.id === 'eurosky',
)!

/** The most posts `getPosts` takes at once. */
const POSTS_CHUNK = 25

/** The news labeler's labels, by the URI of the post they apply to. */
export type NewsLabels = Map<string, com.atproto.label.defs.Label[]>

/**
 * Call options that ask the appview for the news labeler's labels on top of
 * the viewer's subscriptions. A per-call `labelers` replaces the client's own
 * set, so the subscriptions are carried over explicitly. Empty when the build
 * does not enable news topics.
 */
export function newsLabelerCallOptions(client: Client): {
  labelers?: DidString[]
} {
  if (!ENABLE_NEWS_TOPICS) return {}
  return {labelers: [...client.labelers, NEWS_LABELER_DID]}
}

/**
 * The news labeler's labels on the given posts, for readers whose appview does
 * not index the labeler: read through the Eurosky appview and merged in with
 * {@link withNewsLabels}. Empty when the reader's appview is Eurosky's, whose
 * posts already carry them.
 */
export async function fetchNewsLabels(uris: string[]): Promise<NewsLabels> {
  if (
    !ENABLE_NEWS_TOPICS ||
    getAppViewDid(BLUESKY_PROXY_DID) === EUROSKY_APPVIEW.did
  ) {
    return new Map()
  }
  const client = createServiceClient(EUROSKY_APPVIEW.url)
  const chunks: string[][] = []
  for (let i = 0; i < uris.length; i += POSTS_CHUNK) {
    chunks.push(uris.slice(i, i + POSTS_CHUNK))
  }
  const responses = await Promise.all(
    chunks.map(chunk =>
      client.call(
        app.bsky.feed.getPosts,
        {uris: chunk as AtUriString[]},
        {labelers: [NEWS_LABELER_DID]},
      ),
    ),
  )
  const byUri: NewsLabels = new Map()
  for (const post of responses.flatMap(res => res.posts)) {
    const labels = (post.labels ?? []).filter(
      label => label.src === NEWS_LABELER_DID,
    )
    if (labels.length > 0) byUri.set(post.uri, labels)
  }
  return byUri
}

/**
 * The post with the news labeler's labels added, skipping any the appview
 * already returned.
 */
export function withNewsLabels(
  post: app.bsky.feed.defs.PostView,
  newsLabels: NewsLabels | undefined,
): app.bsky.feed.defs.PostView {
  const extra = newsLabels
    ?.get(post.uri)
    ?.filter(
      label =>
        !post.labels?.some(
          existing => existing.src === label.src && existing.val === label.val,
        ),
    )
  if (!extra?.length) return post
  return {...post, labels: [...(post.labels ?? []), ...extra]}
}

/** A topic the news labeler gave an article's posts, and on how many. */
export type NewsTopic = {
  label: com.atproto.label.defs.Label
  count: number
}

/**
 * The topics of an article, read from the news labeler's labels on the posts
 * that share it, most common first. The labeler tags posts, not the article
 * URL, so the posts' consensus stands in for the article's own topics.
 */
export function rankNewsTopics(
  posts: app.bsky.feed.defs.PostView[],
  newsLabels: NewsLabels | undefined,
  limit = 3,
): NewsTopic[] {
  const topics = new Map<string, NewsTopic>()
  for (const post of posts) {
    const labels = withNewsLabels(post, newsLabels).labels ?? []
    /* One vote per post, however often the post repeats a topic. */
    const seen = new Set<string>()
    for (const label of labels) {
      if (label.src !== NEWS_LABELER_DID || label.neg) continue
      if (seen.has(label.val)) continue
      seen.add(label.val)
      const topic = topics.get(label.val)
      if (topic) {
        topic.count++
      } else {
        topics.set(label.val, {label, count: 1})
      }
    }
  }
  return Array.from(topics.values())
    .sort((x, y) => y.count - x.count || x.label.val.localeCompare(y.label.val))
    .slice(0, limit)
}

/**
 * Feed items with the news labeler's labels merged into their posts. Returns
 * the same array when none of its posts gained a label, so a cached feed page
 * that is unaffected keeps its identity.
 */
export function withNewsLabelsInFeed(
  feed: app.bsky.feed.defs.FeedViewPost[],
  newsLabels: NewsLabels,
): app.bsky.feed.defs.FeedViewPost[] {
  let changed = false
  const next = feed.map(item => {
    const post = withNewsLabels(item.post, newsLabels)
    if (post === item.post) return item
    changed = true
    return {...item, post}
  })
  return changed ? next : feed
}
