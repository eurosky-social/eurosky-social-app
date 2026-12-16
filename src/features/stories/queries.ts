import {useState} from 'react'
import {type AtUriString} from '@atproto/syntax'
import {useInfiniteQuery, useQueries, useQuery} from '@tanstack/react-query'

import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient, useMaybePdsClient} from '#/state/session'
import {
  buildDutchApiUrl,
  DUTCH_WORLD_SCOPE,
  IS_DUTCH_API_CONFIGURED,
} from '#/features/news/dutch/config'
import {fetchDutchApi} from '#/features/news/dutch/queries'
import {
  type DutchArticleLookupResponse,
  type DutchEventResponse,
  type DutchStoryResponse,
  type DutchThreadsResponse,
} from '#/features/news/dutch/types'
import {app} from '#/lexicons'
import {chunk, inRequestedOrder} from './conversation'
import {
  isNewsBadRequestError,
  isNewsNotFoundError,
  retryNewsRead,
} from './errors'
import {nextStoriesOffset} from './paging'

/**
 * Stories are the same for every reader: the world scope, stories only (not
 * the recurring weather and football threads), covered by two or more
 * outlets.
 */
const STORY_FILTERS = {
  scope: DUTCH_WORLD_SCOPE,
  kind: 'story',
  minOutlets: 2,
} as const

/** Enough for a group's bands (ten) after stories shown earlier are skipped. */
export const STORIES_PAGE_SIZE = 20

/**
 * The service refits hourly and articles trickle in between fits, so there is
 * nothing to gain from asking more often.
 */
const STORIES_STALE_TIME = STALE.MINUTES.FIVE

/*
 * How long a list read may take: longer than the service's usual limit, as a
 * slow answer beats an empty page, and the service does the work either way.
 */
const LIST_READ_TIMEOUT_MS = 20_000

/** The orders the Stories tab reads. */
export type StoriesSort = 'burst' | 'discussed'

export type StoriesQueryParams = {
  sort: StoriesSort
  /** A theme slug: the stories of one section. */
  theme?: string
  /** A topic slug: the stories carrying it. */
  topic?: string
  /** Only stories with an event in the last N days. */
  days?: number
  /**
   * The reader's languages, as comma-separated ISO 639-1 codes: only stories
   * with an article in one of them, each with its lead in them (`leadIn`).
   */
  lang?: string
  limit?: number
}

export const storiesQueryKeyRoot = 'stories'
export const createStoriesQueryKey = (args: StoriesQueryParams) =>
  createQueryKey(storiesQueryKeyRoot, args)

/**
 * One page of a story list. Languages are a strict filter, so `lang` is
 * always sent when the reader has some: the service drops the stories with no
 * article in them. Should it reject the languages (EUR-806), the page is read
 * without them rather than not at all, and the app's own filter
 * (`readableListStories`) still leaves out what the reader can't read.
 */
async function readStoriesPage(
  pdsClient: NonNullable<ReturnType<typeof useMaybePdsClient>>,
  params: StoriesQueryParams,
  offset: number,
): Promise<DutchThreadsResponse> {
  const read = (query: StoriesQueryParams) =>
    fetchDutchApi<DutchThreadsResponse>(
      pdsClient,
      buildDutchApiUrl('/api/threads', {...STORY_FILTERS, ...query, offset}),
      {timeoutMs: LIST_READ_TIMEOUT_MS},
    )
  try {
    return await read(params)
  } catch (error) {
    if (!params.lang || !isNewsBadRequestError(error)) throw error
    logger.warn('stories: languages rejected', {safeMessage: error})
    return read({...params, lang: undefined})
  }
}

/** A list of stories from `/api/threads`, paged by offset. */
export function useStoriesQuery({
  sort,
  theme,
  topic,
  days,
  lang,
  limit = STORIES_PAGE_SIZE,
  enabled = true,
}: StoriesQueryParams & {enabled?: boolean}) {
  const pdsClient = useMaybePdsClient()
  const params = {sort, theme, topic, days, lang, limit}
  return useInfiniteQuery({
    queryKey: createStoriesQueryKey(params),
    staleTime: STORIES_STALE_TIME,
    retry: retryNewsRead,
    enabled: enabled && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    initialPageParam: 0,
    async queryFn({pageParam}) {
      return readStoriesPage(pdsClient!, params, pageParam)
    },
    getNextPageParam: nextStoriesOffset,
  })
}

export const storiesFirstPageQueryKeyRoot = 'storiesFirstPage'
export const createStoriesFirstPageQueryKey = (args: StoriesQueryParams) =>
  createQueryKey(storiesFirstPageQueryKeyRoot, args)

/** Lists the news service is asked for at the same time. */
const STORIES_LISTS_AT_ONCE = 4

/**
 * The first page of several story lists, in the order asked: the Stories
 * tab's groups other than Top stories. Each is undefined until it loads.
 *
 * Asking the news service for many lists at once made each answer slow
 * enough to time out, so a few are asked at a time, in page order, the next
 * as each one answers.
 */
export function useStoriesFirstPageQueries({
  lists,
  enabled = true,
}: {
  lists: StoriesQueryParams[]
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  /*
   * How many lists may load so far. When the lists change, such as the
   * reader's languages, loading starts again from the first few rather than
   * asking for every changed list at once.
   */
  const signature = JSON.stringify(lists)
  const [stage, setStage] = useState({signature, open: STORIES_LISTS_AT_ONCE})
  const open =
    stage.signature === signature ? stage.open : STORIES_LISTS_AT_ONCE
  const results = useQueries({
    queries: lists.map(
      ({sort, theme, topic, days, lang, limit = STORIES_PAGE_SIZE}, index) => {
        const params = {sort, theme, topic, days, lang, limit}
        return {
          queryKey: createStoriesFirstPageQueryKey(params),
          staleTime: STORIES_STALE_TIME,
          retry: retryNewsRead,
          enabled:
            enabled && index < open && IS_DUTCH_API_CONFIGURED && !!pdsClient,
          async queryFn() {
            return (await readStoriesPage(pdsClient!, params, 0)).threads
          },
        }
      },
    ),
  })
  const settled = results.filter(
    r => (r.isSuccess || r.isError) && r.fetchStatus !== 'fetching',
  ).length
  const nextOpen = settled + STORIES_LISTS_AT_ONCE
  /* Adjusting state while rendering, as React recommends over an effect. */
  if (stage.signature !== signature || nextOpen > stage.open) {
    setStage({signature, open: Math.max(open, nextOpen)})
  }
  return results
}

export const storyQueryKeyRoot = 'story'
export const createStoryQueryKey = (args: {key: string}) =>
  createQueryKey(storyQueryKeyRoot, args)

/**
 * One story with every event, article and post. The service follows a key
 * that was taken over to its successor (`supersededBy`), and answers a key
 * that left before rows were kept with an archived snapshot.
 */
export function useStoryQuery({
  key,
  enabled = true,
}: {
  key: string | undefined
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  return useQuery({
    queryKey: createStoryQueryKey({key: key ?? ''}),
    staleTime: STORIES_STALE_TIME,
    retry: retryNewsRead,
    enabled: enabled && !!key && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    async queryFn() {
      return fetchDutchApi<DutchStoryResponse>(
        pdsClient!,
        buildDutchApiUrl(`/api/threads/${encodeURIComponent(key!)}`, {
          scope: DUTCH_WORLD_SCOPE,
        }),
      )
    },
  })
}

export const storyEventQueryKeyRoot = 'storyEvent'
export const createStoryEventQueryKey = (args: {key: string}) =>
  createQueryKey(storyEventQueryKeyRoot, args)

/**
 * One event with every article and post. It still answers once the event has
 * left its story, which is why the article page reads it.
 */
export function useStoryEventQuery({
  key,
  enabled = true,
}: {
  key: string | undefined
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  return useQuery({
    queryKey: createStoryEventQueryKey({key: key ?? ''}),
    staleTime: STORIES_STALE_TIME,
    retry: retryNewsRead,
    enabled: enabled && !!key && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    async queryFn() {
      return fetchDutchApi<DutchEventResponse>(
        pdsClient!,
        buildDutchApiUrl(`/api/events/${encodeURIComponent(key!)}`, {
          scope: DUTCH_WORLD_SCOPE,
        }),
      )
    },
  })
}

export const articleLookupQueryKeyRoot = 'articleLookup'
export const createArticleLookupQueryKey = (args: {uri: string}) =>
  createQueryKey(articleLookupQueryKeyRoot, args)

/**
 * Where an article sits: its outlet, its outlet's post, its event and its
 * story. `null` when the service answers 404; `article.known` is false for an
 * address it has never held.
 */
export function useArticleLookupQuery({
  uri,
  enabled = true,
}: {
  uri: string | undefined
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  return useQuery({
    queryKey: createArticleLookupQueryKey({uri: uri ?? ''}),
    staleTime: STORIES_STALE_TIME,
    retry: retryNewsRead,
    enabled: enabled && !!uri && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    async queryFn() {
      try {
        const data = await fetchDutchApi<DutchArticleLookupResponse>(
          pdsClient!,
          buildDutchApiUrl('/api/articles', {
            uri: uri!,
            scope: DUTCH_WORLD_SCOPE,
          }),
        )
        return data.article
      } catch (error) {
        if (isNewsNotFoundError(error)) return null
        throw error
      }
    },
  })
}

export const storyPostsQueryKeyRoot = 'storyPosts'
export const createStoryPostsQueryKey = (args: {uris: string[]}) =>
  createQueryKey(storyPostsQueryKeyRoot, args)

/** URIs one `getPosts` call takes. */
const POSTS_PER_LOOKUP = 25

/**
 * The Bluesky posts the news service named, looked up for their authors,
 * counts and media, in the order given. Only these posts: no search.
 */
export function useStoryPostsQuery({
  uris,
  enabled = true,
}: {
  uris: string[]
  enabled?: boolean
}) {
  const client = useAppviewClient()
  return useQuery({
    queryKey: createStoryPostsQueryKey({uris}),
    staleTime: STALE.MINUTES.ONE,
    enabled: enabled && uris.length > 0,
    async queryFn() {
      const pages = await Promise.all(
        chunk(uris, POSTS_PER_LOOKUP).map(part =>
          client.call(app.bsky.feed.getPosts, {
            uris: part as AtUriString[],
          }),
        ),
      )
      return inRequestedOrder(
        uris,
        pages.flatMap(page => page.posts),
      )
    },
  })
}
