import {type UriString} from '@atproto/lex'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {usePostedComments} from '#/features/mediaTime/postedComments'
import {useMomentPosts} from '#/features/mediaTime/useMomentPosts'
import {app} from '#/lexicons'
import {PODCAST_MOMENTS_ENABLED} from '../config'
import {type EpisodeComment, readEpisodeComments} from './comments'
import {episodeUrl} from './episodeLink'

/** Posts asked for per page of the search, its most. */
const PAGE = 100
/** Pages read at most: an episode with more comments shows its newest. */
const MAX_PAGES = 3

/**
 * Searches running at once. A list of episodes asks for each row's comments
 * to show its count, and the search cannot be asked about several at a time.
 */
const MAX_AT_ONCE = 4
let running = 0
const queued: (() => void)[] = []

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_AT_ONCE) {
    await new Promise<void>(resolve => queued.push(resolve))
  }
  running++
  try {
    return await work()
  } finally {
    running--
    queued.shift()?.()
  }
}

export const createEpisodeCommentsQueryKey = (args: {url: string}) =>
  createQueryKey('podcastEpisodeComments', args)

/**
 * An episode's comments: every post in the network that links to the
 * episode, newest first, found by searching for its address. Nothing is
 * written anywhere to make an episode commentable, and nobody runs an
 * account for it. The cost is that the search is the only index: it takes a
 * few seconds to learn of a new post, and it has to be asked per episode.
 *
 * A comment this app has just posted is added from the app's own note of
 * it until the search has it.
 */
export function useEpisodeComments({
  feedUrl,
  episodeId,
  enabled = true,
}: {
  feedUrl: string
  episodeId: string
  enabled?: boolean
}): {
  comments: EpisodeComment[]
  loading: boolean
  /** The episode has more comments than were read. */
  partial: boolean
} {
  const client = useAppviewClient()
  const url = episodeUrl(feedUrl, episodeId)
  const query = useQuery({
    queryKey: createEpisodeCommentsQueryKey({url}),
    enabled: PODCAST_MOMENTS_ENABLED && enabled && !!episodeId,
    staleTime: STALE.MINUTES.FIVE,
    queryFn: () =>
      inTurn(async () => {
        const posts: app.bsky.feed.defs.PostView[] = []
        let cursor: string | undefined
        for (let page = 0; page < MAX_PAGES; page++) {
          const data = await client.call(app.bsky.feed.searchPosts, {
            q: url,
            url: url as UriString,
            sort: 'latest',
            limit: PAGE,
            cursor,
          })
          posts.push(...data.posts)
          cursor = data.cursor
          if (!cursor || data.posts.length < PAGE) break
        }
        return {comments: readEpisodeComments(posts, url), partial: !!cursor}
      }),
  })

  // Comments posted from here that the search does not list yet.
  const found = query.data?.comments ?? NO_COMMENTS
  const known = new Set<string>(found.map(comment => comment.post.uri))
  const pending = usePostedComments(url).filter(c => !known.has(c.uri))
  const pendingPosts = useMomentPosts(pending.map(c => c.uri))
  const fresh: EpisodeComment[] = pending.flatMap(c => {
    const post = pendingPosts.data?.find(p => p.uri === c.uri)
    return post ? [{post, seconds: c.seconds}] : []
  })

  return {
    comments: fresh.length ? [...fresh, ...found] : found,
    loading: query.isLoading,
    partial: query.data?.partial ?? false,
  }
}

const NO_COMMENTS: EpisodeComment[] = []
