import {AtUri, type HandleString} from '@atproto/syntax'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {usePostQuotesQuery} from '#/state/queries/post-quotes'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {isReadablePost} from '#/features/stories/language'
import {app, com} from '#/lexicons'
import * as bsky from '#/types/bsky'

/**
 * A video post and its direct replies, for Watch's video page. One thread
 * fetch, one level deep; the address may name the publication by handle.
 */
export function useWatchVideoQuery({uri}: {uri: string}) {
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('useWatchVideoQuery', {uri}),
    staleTime: STALE.SECONDS.FIFTEEN,
    async queryFn() {
      const urip = new AtUri(uri)
      if (!urip.host.startsWith('did:')) {
        const data = await client.call(com.atproto.identity.resolveHandle, {
          handle: urip.host as HandleString,
        })
        urip.host = data.did
      }
      const data = await client.call(app.bsky.feed.getPostThread, {
        uri: urip.toString(),
        depth: 1,
        parentHeight: 0,
      })
      const thread = data.thread
      if (!bsky.isType(app.bsky.feed.defs.threadViewPost, thread)) {
        throw new Error('Video not found')
      }
      const replies = (thread.replies ?? [])
        .filter(reply => bsky.isType(app.bsky.feed.defs.threadViewPost, reply))
        .map(reply => (reply as app.bsky.feed.defs.ThreadViewPost).post)
      return {post: thread.post, replies}
    },
  })
}

/**
 * The video page's conversation: replies and quotes together, newest
 * first, each post once, and only posts in the reader's languages, as on
 * the story page.
 */
export function useWatchVideoConversation(uri: string | undefined) {
  const languages = useNewsLanguages()
  const thread = useWatchVideoQuery({uri: uri ?? ''})
  const quotes = usePostQuotesQuery(thread.data?.post.uri, {
    quoteSort: 'latest',
  })
  const seen = new Set<string>()
  const posts = [
    ...(thread.data?.replies ?? []),
    ...(quotes.data?.pages.flatMap(page => page.posts) ?? []),
  ]
    .filter(post => !seen.has(post.uri) && !!seen.add(post.uri))
    .filter(post => isReadablePost(post, languages))
    .sort((x, y) => y.indexedAt.localeCompare(x.indexedAt))
  return {
    posts: thread.data ? posts : undefined,
    loading: thread.isLoading || quotes.isLoading,
  }
}

/** A word count under which a first line reads as a kicker, not a title. */
const KICKER_WORDS = 3

/**
 * A video post's text as a video page shows it: an optional kicker (a short
 * first line such as “Now streaming”), the title, then the description,
 * with where the description starts in the text (UTF-16), so its links can
 * be kept.
 */
export function splitVideoText(text: string): {
  kicker?: string
  title: string
  description: string
  descriptionStart: number
} {
  const blocks: {text: string; start: number}[] = []
  const re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g
  for (const match of text.matchAll(re)) {
    const block = match[0].trim()
    if (block) blocks.push({text: block, start: match.index ?? 0})
  }
  if (blocks.length === 0) {
    return {title: '', description: '', descriptionStart: text.length}
  }
  const first = blocks[0].text
  const kicker =
    blocks.length > 1 &&
    first.split(/\s+/).length <= KICKER_WORDS &&
    !/[.!?:]$/.test(first)
      ? first
      : undefined
  const titleBlock = kicker ? blocks[1] : blocks[0]
  const rest = blocks[blocks.indexOf(titleBlock) + 1]
  return {
    kicker,
    title: titleBlock.text.replace(/\s+/g, ' '),
    description: rest ? text.slice(rest.start).trim() : '',
    descriptionStart: rest ? rest.start : text.length,
  }
}
