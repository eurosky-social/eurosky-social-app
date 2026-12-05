import {type TimedComment} from '#/features/mediaTime/moments'
import {getMediaTime} from '#/features/mediaTime/record'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {parseEpisodeUrl} from './episodeLink'

type PostView = app.bsky.feed.defs.PostView

/** A post about an episode, and the second it is linked to, if any. */
export type EpisodeComment = {
  post: PostView
  seconds?: number
}

/**
 * How a post refers to the episode at `url`: not at all (`undefined`), or
 * with the second it names, if it names one. A post counts when its link
 * card or one of its links is the episode's address. The second comes from
 * the post's media time field, else from a time link.
 */
export function readEpisodeComment(
  post: PostView,
  url: string,
): EpisodeComment | undefined {
  let found = false
  let linked: number | undefined

  const note = (candidate: string | undefined) => {
    const link = parseEpisodeUrl(candidate)
    if (!link || link.url !== url) return
    found = true
    linked ??= link.seconds
  }

  if (bsky.isType(app.bsky.embed.external.view, post.embed)) {
    note(post.embed.external?.uri)
  } else if (
    // A quote post that also carries the card.
    bsky.isType(app.bsky.embed.recordWithMedia.view, post.embed) &&
    bsky.isType(app.bsky.embed.external.view, post.embed.media)
  ) {
    note(post.embed.media.external?.uri)
  }
  const record = bsky.isType(app.bsky.feed.post, post.record)
    ? post.record
    : undefined
  for (const facet of record?.facets ?? []) {
    for (const feature of facet.features) {
      const uri = (feature as {uri?: unknown}).uri
      if (typeof uri === 'string') note(uri)
    }
  }
  if (!found) return undefined

  const seconds = getMediaTime(post.record) ?? linked
  return {post, ...(seconds !== undefined ? {seconds} : {})}
}

/**
 * The search's answer as an episode's comments: only posts that really link
 * to it, each once, top-level posts only. A reply that repeats the link
 * belongs to the conversation under the comment it answers.
 */
export function readEpisodeComments(
  posts: readonly PostView[],
  url: string,
): EpisodeComment[] {
  const seen = new Set<string>()
  const comments: EpisodeComment[] = []
  for (const post of posts) {
    if (seen.has(post.uri)) continue
    const record = bsky.isType(app.bsky.feed.post, post.record)
      ? post.record
      : undefined
    if (record?.reply) continue
    const comment = readEpisodeComment(post, url)
    if (!comment) continue
    seen.add(post.uri)
    comments.push(comment)
  }
  return comments
}

/** The comments linked to a second, as the moments code takes them. */
export function timedComments(comments: EpisodeComment[]): TimedComment[] {
  return comments.flatMap(({post, seconds}) =>
    seconds === undefined ? [] : [{uri: post.uri, seconds}],
  )
}
