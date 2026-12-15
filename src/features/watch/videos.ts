import {AtUri} from '@atproto/syntax'

import {parseEmbedPlayerFromUrl} from '#/lib/strings/embed-player'
import {isInvalidHandle} from '#/lib/strings/handles'
import {type VideoCardData} from '#/components/news/types'
import {toVideoCardData} from '#/features/stories/conversation'
import {type app} from '#/lexicons'
import {parseEmbed} from '#/types/bsky/post'

/** Longest a YouTube card's title runs before it is cut, in characters. */
const TITLE_MAX = 140

/**
 * Post text runs over lines, often a kicker line (“Now streaming”) then the
 * headline; a card title is one run of text. Lines that end a sentence run
 * on; others are set apart with an en dash.
 */
export function oneLine(text: string) {
  return text
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .reduce(
      (out, line) =>
        !out
          ? line
          : /[.!?:;,…"”’)]$/.test(out)
            ? `${out} ${line}`
            : `${out}\u00a0– ${line}`,
      '',
    )
}

/** A publication's video post, as Watch ranks it. */
export type WatchVideo = {
  /** The post's URI; also the card's key. */
  uri: string
  /** The publication's account. */
  did: string
  kind: 'video' | 'short'
  source: 'upload' | 'youtube'
  /** When it was posted, ISO 8601. */
  at: string
  likes: number
  reposts: number
  replies: number
  quotes: number
  /** The post's first language, base code (`en`), when it says. */
  language?: string
  card: VideoCardData
}

type VideoPost = Pick<
  app.bsky.feed.defs.PostView,
  | 'uri'
  | 'author'
  | 'record'
  | 'embed'
  | 'indexedAt'
  | 'likeCount'
  | 'repostCount'
  | 'replyCount'
  | 'quoteCount'
>

/** The handle in addresses, or the DID when the handle is broken. */
function actorSegment(author: {did: string; handle: string}) {
  return author.handle && !isInvalidHandle(author.handle)
    ? author.handle
    : author.did
}

/** The video page for a landscape video. */
export function watchVideoHref(post: Pick<VideoPost, 'uri' | 'author'>) {
  return `/watch/video/${actorSegment(post.author)}/${new AtUri(post.uri).rkey}`
}

/**
 * The shorts player, starting at this short and moving through the shorts
 * of the shelf it was opened from (`all` for the See all page).
 */
export function watchShortHref(uri: string, scope: 'shelf' | 'all' = 'shelf') {
  return `/shorts?shelf=${scope}&initialPostUri=${encodeURIComponent(uri)}`
}

/** The YouTube video a post links to, if it links to one. */
export function youTubeLink(post: Pick<VideoPost, 'embed'>) {
  const embed = parseEmbed(post.embed)
  const link =
    embed.type === 'link'
      ? embed.view.external
      : embed.type === 'post_with_media' && embed.media.type === 'link'
        ? embed.media.view.external
        : undefined
  if (!link) return undefined
  const player = parseEmbedPlayerFromUrl(link.uri)
  if (player?.type !== 'youtube_video' && player?.type !== 'youtube_short') {
    return undefined
  }
  return {link, short: player.type === 'youtube_short'}
}

/**
 * A publication's post as a Watch video: an uploaded video, or a link to a
 * YouTube video or short. Landscape videos lead to the video page, shorts to
 * the shorts player. `null` for any other post.
 */
export function toWatchVideo(post: VideoPost): WatchVideo | null {
  const counts = {
    likes: post.likeCount ?? 0,
    reposts: post.repostCount ?? 0,
    replies: post.replyCount ?? 0,
    quotes: post.quoteCount ?? 0,
  }
  const langs = (post.record as {langs?: string[]}).langs
  const language = langs?.[0]?.toLowerCase().split(/[-_]/)[0]
  const upload = toVideoCardData(post)
  if (upload?.thumbnail) {
    const kind = upload.kind === 'short' ? 'short' : 'video'
    return {
      uri: post.uri,
      did: post.author.did,
      kind,
      source: 'upload',
      at: post.indexedAt,
      ...counts,
      language,
      card: {
        ...upload,
        title: oneLine(upload.title),
        kind,
        href:
          kind === 'short' ? watchShortHref(post.uri) : watchVideoHref(post),
      },
    }
  }
  const youTube = youTubeLink(post)
  /* Never an empty picture: a link without a preview image is left out. */
  if (!youTube?.link.thumb) return null
  const {link, short} = youTube
  const name = post.author.displayName?.trim() || post.author.handle
  const title = oneLine(link.title) || name
  const kind = short ? 'short' : 'video'
  return {
    uri: post.uri,
    did: post.author.did,
    kind,
    source: 'youtube',
    at: post.indexedAt,
    ...counts,
    language,
    card: {
      key: post.uri,
      /*
       * HOOK(video, EUR-827): YouTube shorts open the video page, which asks
       * for consent to YouTube as posts do; the shorts player plays uploads.
       */
      href: watchVideoHref(post),
      kind,
      title:
        title.length > TITLE_MAX
          ? `${title.slice(0, TITLE_MAX - 1).trimEnd()}…`
          : title,
      thumbnail: link.thumb ?? null,
      channel: {name, avatar: post.author.avatar ?? null},
      at: post.indexedAt,
    },
  }
}
