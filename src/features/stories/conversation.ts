import {AtUri} from '@atproto/syntax'

import {makeProfileLink} from '#/lib/routes/links'
import {type VideoCardData} from '#/components/news/types'
import {type DutchEvent} from '#/features/news/dutch/types'
import {type app} from '#/lexicons'
import {parseEmbed} from '#/types/bsky/post'
import {sortEventsNewestFirst} from './events'

/**
 * The posts a conversation shows: those the service matched by a link to one
 * of the articles, newest event first and the service's order within an
 * event, each once. Keyword matches are left out: they can be noisy.
 */
export function linkedPostUris(
  events: readonly Pick<DutchEvent, 'day' | 'posts'>[],
): string[] {
  const seen = new Set<string>()
  const uris: string[] = []
  for (const event of sortEventsNewestFirst(events)) {
    for (const post of event.posts ?? []) {
      if (post.how !== 'link' || seen.has(post.uri)) continue
      seen.add(post.uri)
      uris.push(post.uri)
    }
  }
  return uris
}

/**
 * The looked-up posts in the order asked for. Posts the lookup did not
 * return, deleted or unavailable, are dropped.
 */
export function inRequestedOrder<T extends {uri: string}>(
  uris: readonly string[],
  posts: readonly T[],
): T[] {
  const byUri = new Map(posts.map(post => [post.uri, post]))
  return uris.flatMap(uri => {
    const post = byUri.get(uri)
    return post ? [post] : []
  })
}

/** Whether a post carries a video, on its own or beside a quoted post. */
export function hasVideo(post: Pick<app.bsky.feed.defs.PostView, 'embed'>) {
  const embed = parseEmbed(post.embed)
  return (
    embed.type === 'video' ||
    (embed.type === 'post_with_media' && embed.media.type === 'video')
  )
}

/** Up to `size` at a time: how many URIs one `getPosts` call takes. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size))
  }
  return chunks
}

/** The conversation's tiers, in the order the page shows them. */
export type ConversationTiers<T> = {
  /** By people the reader follows, publications left out. */
  network: T[]
  /** By everyone else on Bluesky, publications left out. */
  atmosphere: T[]
}

/*
 * HOOK(social, EUR-758): the In your network tier only sees posts the news
 * service linked to the coverage. Catching every post by people the reader
 * follows needs a search of their posts for the articles' links, or a service
 * endpoint.
 */
/**
 * Splits looked-up posts into the conversation's tiers, keeping their order
 * within each. Posts by publications are left out, even ones the reader
 * follows: the conversation is people talking about the story, not outlets
 * promoting it.
 */
export function tierPosts<
  T extends {author: {did: string; viewer?: {following?: string}}},
>(
  posts: readonly T[],
  publisherDids: ReadonlySet<string>,
): ConversationTiers<T> {
  const tiers: ConversationTiers<T> = {network: [], atmosphere: []}
  for (const post of posts) {
    if (publisherDids.has(post.author.did)) continue
    if (post.author.viewer?.following) tiers.network.push(post)
    else tiers.atmosphere.push(post)
  }
  return tiers
}

/** The Bluesky accounts of the outlets whose articles are given. */
export function publisherDids(
  articles: readonly {outlet?: {did?: string | null} | null}[],
): Set<string> {
  return new Set(
    articles
      .map(article => article.outlet?.did)
      .filter((did): did is string => !!did),
  )
}

/** A video post's video, if it carries one. */
function videoOf(post: Pick<app.bsky.feed.defs.PostView, 'embed'>) {
  const embed = parseEmbed(post.embed)
  if (embed.type === 'video') return embed.view
  if (embed.type === 'post_with_media' && embed.media.type === 'video') {
    return embed.media.view
  }
  return undefined
}

/** Longest a video card's title runs before it is cut, in characters. */
const VIDEO_TITLE_MAX = 140

/*
 * HOOK(video, EUR-766): never sets durationSeconds (Bluesky does not report it)
 * and never yields kind 'live'. Fill both when a video source provides them;
 * full-screen playback is EUR-766.
 */
/**
 * A post with a video as a video card: the post's text as its title, the
 * author as its channel, and taller-than-wide videos as shorts. Leads to the
 * post. `null` for a post without a video.
 */
export function toVideoCardData(
  post: Pick<
    app.bsky.feed.defs.PostView,
    'uri' | 'author' | 'record' | 'embed' | 'indexedAt'
  >,
): VideoCardData | null {
  const video = videoOf(post)
  if (!video) return null
  const ratio = video.aspectRatio
  const text = (post.record as {text?: string}).text?.trim() ?? ''
  const name = post.author.displayName?.trim() || post.author.handle
  return {
    key: post.uri,
    href: makeProfileLink(post.author, 'post', new AtUri(post.uri).rkey),
    kind: ratio && ratio.height > ratio.width ? 'short' : 'video',
    title:
      text.length > VIDEO_TITLE_MAX
        ? `${text.slice(0, VIDEO_TITLE_MAX - 1).trimEnd()}…`
        : text || name,
    thumbnail: video.thumbnail ?? null,
    channel: {name, avatar: post.author.avatar ?? null},
    at: post.indexedAt,
  }
}
