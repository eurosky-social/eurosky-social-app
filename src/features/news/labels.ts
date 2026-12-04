import {type Client, type DidString} from '@atproto/lex'

import {NEWS_LABELER_DID as BASE_NEWS_LABELER_DID} from '#/lib/constants'
import {createServiceClient} from '#/lib/lexClient'
import {type app, com} from '#/lexicons'

/**
 * newslabeler.eurosky.social. The news section applies it by default, whether
 * or not the viewer subscribes to it.
 */
export const NEWS_LABELER_DID = BASE_NEWS_LABELER_DID as DidString

/**
 * The labeler's own service, from its DID document. Neither the Bluesky nor the
 * Eurosky appview ingests this labeler yet, so its labels are read from here.
 */
const NEWS_LABELER_SERVICE = 'https://labeler.wireservice.net'

/** URIs per `queryLabels` request, to keep the query string short. */
const LABELS_CHUNK = 25

/** The news labeler's labels, by the URI of the post they apply to. */
export type NewsLabels = Map<string, com.atproto.label.defs.Label[]>

/**
 * Call options that ask the appview for the news labeler's labels on top of
 * the viewer's subscriptions. A per-call `labelers` replaces the client's own
 * set, so the subscriptions are carried over explicitly.
 */
export function newsLabelerCallOptions(client: Client) {
  return {labelers: [...client.labelers, NEWS_LABELER_DID]}
}

/**
 * The news labeler's current labels on the given posts, read from the labeler
 * itself. Until an appview ingests the labeler, its labels are not hydrated on
 * the posts, so they are merged in with {@link withNewsLabels}.
 */
export async function fetchNewsLabels(uris: string[]): Promise<NewsLabels> {
  const client = createServiceClient(NEWS_LABELER_SERVICE)
  const chunks: string[][] = []
  for (let i = 0; i < uris.length; i += LABELS_CHUNK) {
    chunks.push(uris.slice(i, i + LABELS_CHUNK))
  }
  const responses = await Promise.all(
    chunks.map(uriPatterns =>
      client.call(com.atproto.label.queryLabels, {
        uriPatterns,
        sources: [NEWS_LABELER_DID],
        limit: 250,
      }),
    ),
  )
  /* Replay in order, so a negation removes the label it negates. */
  const byUri = new Map<string, Map<string, com.atproto.label.defs.Label>>()
  for (const label of responses.flatMap(res => res.labels)) {
    let current = byUri.get(label.uri)
    if (!current) {
      current = new Map()
      byUri.set(label.uri, current)
    }
    if (label.neg) {
      current.delete(label.val)
    } else {
      current.set(label.val, label)
    }
  }
  return new Map(
    Array.from(byUri, ([uri, labels]) => [uri, Array.from(labels.values())]),
  )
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
