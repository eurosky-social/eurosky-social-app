import {type Client} from '@atproto/lex'

import {createServiceClient} from '#/lib/lexClient'
import {matchXrpcError} from '#/lib/xrpc-error'
import {app, social} from '#/lexicons'
import {TOPICS_SERVICE_URL} from './config'
import {topicKey, utf8Length} from './tag'

export type TopicView = social.eurosky.topic.defs.TopicView

let client: Client | undefined

/** Unauthenticated client for the topics service. */
export function getTopicsClient(): Client {
  client ??= createServiceClient(TOPICS_SERVICE_URL)
  return client
}

/** How many suggestions the composer's topic field shows. */
export const TOPIC_SUGGESTION_LIMIT = 8

/** The longest `q` `searchTopics` takes, in UTF-8 bytes. */
const SEARCH_MAX_BYTES = 100

/**
 * What to ask `searchTopics` for: what was typed, cut to what the service
 * takes. Undefined when it has nothing a topic could start with (only spaces
 * or punctuation).
 */
export function searchQueryOf(typed: string): string | undefined {
  let q = typed.trim()
  if (!topicKey(q)) return undefined
  while (utf8Length(q) > SEARCH_MAX_BYTES) {
    q = Array.from(q).slice(0, -1).join('')
  }
  return q
}

/** Topics that start like `q`, the most used first. */
export async function searchTopics(
  q: string,
  limit = TOPIC_SUGGESTION_LIMIT,
): Promise<TopicView[]> {
  const res = await getTopicsClient().call(social.eurosky.topic.searchTopics, {
    q,
    limit,
  })
  return res.topics
}

/**
 * The topic any spelling names ("#PhotoOfTheDay" finds "Photo of the Day"),
 * or null when nobody has used it yet.
 */
export async function getTopic(topic: string): Promise<TopicView | null> {
  try {
    const res = await getTopicsClient().call(social.eurosky.topic.getTopic, {
      topic,
    })
    return res.topic
  } catch (e) {
    if (matchXrpcError(e, social.eurosky.topic.getTopic) === 'TopicNotFound') {
      return null
    }
    throw e
  }
}

/** The most URIs `app.bsky.feed.getPosts` takes. */
export const TOPIC_POSTS_PAGE_SIZE = 25

export type TopicPostsPage = {
  posts: app.bsky.feed.defs.PostView[]
  cursor?: string
}

/**
 * A page of a topic's posts, newest first: their URIs from the topics
 * service, the posts themselves from the viewer's AppView. Posts the AppView
 * no longer has (deleted, taken down) are left out.
 */
export async function fetchTopicPostsPage({
  topic,
  cursor,
  appview,
}: {
  topic: string
  cursor?: string
  appview: Client
}): Promise<TopicPostsPage> {
  const skeleton = await getTopicsClient().call(
    social.eurosky.topic.getTopicPosts,
    {topic, limit: TOPIC_POSTS_PAGE_SIZE, cursor},
  )
  const uris = skeleton.feed.map(item => item.post)
  if (uris.length === 0) {
    return {posts: [], cursor: undefined}
  }
  const res = await appview.call(app.bsky.feed.getPosts, {uris})
  const byUri = new Map(res.posts.map(post => [post.uri, post]))
  return {
    posts: uris.flatMap(uri => byUri.get(uri) ?? []),
    cursor: skeleton.cursor,
  }
}
