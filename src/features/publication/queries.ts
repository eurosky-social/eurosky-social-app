import {useEffect} from 'react'
import {useInfiniteQuery, useQuery, useQueryClient} from '@tanstack/react-query'

import {logger} from '#/logger'
import {GCTIME, STALE} from '#/state/queries'
import {
  PROFILES_BATCH_SIZE,
  useProfileQuery,
  useProfilesBatchQueries,
} from '#/state/queries/profile'
import {createQueryKey} from '#/state/queries/util'
import {useMaybePdsClient} from '#/state/session'
import {
  buildDutchApiUrl,
  DUTCH_WORLD_SCOPE,
  IS_DUTCH_API_CONFIGURED,
} from '#/features/news/dutch/config'
import {fetchDutchApi} from '#/features/news/dutch/queries'
import {
  type DutchOutletArticle,
  type DutchOutletArticlesResponse,
  type DutchThreadsResponse,
} from '#/features/news/dutch/types'
import {retryNewsRead} from '#/features/stories/errors'
import {nextStoriesOffset} from '#/features/stories/paging'
import {type app} from '#/lexicons'
import {type OutletThread, WEEK_MS} from './rules'

/** The most a service read returns. */
const PAGE_LIMIT = 100
/** Reads of a publication's articles or stories for one look at its week. */
const WEEK_PAGES = 3
/* Slower than one card's read: the page can wait a little for its sections. */
const READ_TIMEOUT_MS = 20_000

type PdsClient = NonNullable<ReturnType<typeof useMaybePdsClient>>

/** `/api/outlets/{ref}/threads`: the stories an outlet's articles are in. */
type OutletThreadsResponse = {
  total: number
  limit: number
  offset: number
  threads: OutletThread[]
}

export const publicationWeekQueryKeyRoot = 'publicationWeek'
const createPublicationWeekQueryKey = (args: {slug: string}) =>
  createQueryKey(publicationWeekQueryKeyRoot, args)

/**
 * A publication's last week: its articles, newest first, read a hundred at a
 * time until a week back (at most three reads), and the stories they are in.
 * What Only here, Latest, the weekly count and topic pages are worked out
 * from (HOOK(exclusives, EUR-864), HOOK(counts, EUR-865)).
 */
export function usePublicationWeekQuery({
  slug,
  enabled = true,
}: {
  slug?: string
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  return useQuery({
    queryKey: createPublicationWeekQueryKey({slug: slug ?? ''}),
    staleTime: STALE.MINUTES.FIVE,
    retry: retryNewsRead,
    enabled: enabled && !!slug && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    async queryFn() {
      try {
        const [week, threads] = await Promise.all([
          readWeekOfArticles(pdsClient!, slug!),
          readWeekOfThreads(pdsClient!, slug!),
        ])
        return {...week, ...threads, readAt: Date.now()}
      } catch (error) {
        logger.error('publicationWeek: failed to load', {safeMessage: error})
        throw error
      }
    },
  })
}

async function readWeekOfArticles(client: PdsClient, slug: string) {
  const since = Date.now() - WEEK_MS
  const articles: DutchOutletArticle[] = []
  let complete = false
  for (let page = 0; page < WEEK_PAGES; page++) {
    const data = await laterPageMayFail(page, () =>
      fetchDutchApi<DutchOutletArticlesResponse>(
        client,
        buildDutchApiUrl(`/api/outlets/${encodeURIComponent(slug)}/articles`, {
          limit: PAGE_LIMIT,
          offset: page * PAGE_LIMIT,
        }),
        {timeoutMs: READ_TIMEOUT_MS},
      ),
    )
    if (!data) break
    articles.push(...data.articles)
    const last = data.articles[data.articles.length - 1]
    if (!data.hasMore || !last || Date.parse(last.publishedAt) < since) {
      complete = true
      break
    }
  }
  return {articles, articlesComplete: complete}
}

/**
 * Reads one page of a week. The first page must arrive; a later one that
 * fails or times out ends the week early, so a big title's page still shows
 * what came back and counts it as incomplete.
 */
async function laterPageMayFail<T>(page: number, read: () => Promise<T>) {
  try {
    return await read()
  } catch (error) {
    if (page === 0) throw error
    return undefined
  }
}

async function readWeekOfThreads(client: PdsClient, slug: string) {
  const threads: OutletThread[] = []
  let complete = false
  for (let page = 0; page < WEEK_PAGES; page++) {
    const data = await laterPageMayFail(page, () =>
      fetchDutchApi<OutletThreadsResponse>(
        client,
        buildDutchApiUrl(`/api/outlets/${encodeURIComponent(slug)}/threads`, {
          scope: DUTCH_WORLD_SCOPE,
          days: 7,
          sort: 'burst',
          limit: PAGE_LIMIT,
          offset: page * PAGE_LIMIT,
        }),
        {timeoutMs: READ_TIMEOUT_MS},
      ),
    )
    if (!data) break
    threads.push(
      ...data.threads.map(thread => ({
        key: thread.key,
        theme: thread.theme,
        headline: thread.headline,
        counts: thread.counts,
      })),
    )
    if (
      data.offset + data.threads.length >= data.total ||
      !data.threads.length
    ) {
      complete = true
      break
    }
  }
  return {threads, threadsComplete: complete}
}

export type PublicationStoriesParams = {
  slug: string
  sort: 'burst' | 'discussed' | 'latest'
  /** Only stories with an event in the last N days. */
  days?: number
  /** At least this many publications cover it. */
  minOutlets?: number
  /** A theme slug: only stories on it. */
  theme?: string
  /** The reader's languages, comma-separated, first first. */
  lang?: string
  limit?: number
}

export const publicationStoriesQueryKeyRoot = 'publicationStories'
const createPublicationStoriesQueryKey = (args: PublicationStoriesParams) =>
  createQueryKey(publicationStoriesQueryKeyRoot, args)

/**
 * The stories a publication has an article in, with its article leading each
 * (`boost`), in the reader's languages only. Paged, for its All stories page;
 * the page itself reads the first page.
 */
export function usePublicationStoriesQuery({
  enabled = true,
  ...params
}: PublicationStoriesParams & {enabled?: boolean}) {
  const pdsClient = useMaybePdsClient()
  const {slug, sort, days, minOutlets, theme, lang, limit = 20} = params
  return useInfiniteQuery({
    queryKey: createPublicationStoriesQueryKey({
      slug,
      sort,
      days,
      minOutlets,
      theme,
      lang,
      limit,
    }),
    staleTime: STALE.MINUTES.FIVE,
    retry: retryNewsRead,
    enabled: enabled && !!slug && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    initialPageParam: 0,
    async queryFn({pageParam}) {
      try {
        return await fetchDutchApi<DutchThreadsResponse>(
          pdsClient!,
          buildDutchApiUrl('/api/threads', {
            scope: DUTCH_WORLD_SCOPE,
            kind: 'story',
            outlet: slug,
            boost: slug,
            sort,
            days,
            minOutlets,
            theme,
            lang: lang || undefined,
            limit,
            offset: pageParam,
          }),
          {timeoutMs: READ_TIMEOUT_MS},
        )
      } catch (error) {
        logger.error('publicationStories: failed to load', {
          safeMessage: error,
        })
        throw error
      }
    },
    getNextPageParam: nextStoriesOffset,
  })
}

export const publicationArticlesQueryKeyRoot = 'publicationArticles'
const createPublicationArticlesQueryKey = (args: {slug: string}) =>
  createQueryKey(publicationArticlesQueryKeyRoot, args)

/** Every article of a publication, newest first, 30 at a time. */
export function usePublicationArticlesQuery({
  slug,
  enabled = true,
}: {
  slug?: string
  enabled?: boolean
}) {
  const pdsClient = useMaybePdsClient()
  return useInfiniteQuery({
    queryKey: createPublicationArticlesQueryKey({slug: slug ?? ''}),
    staleTime: STALE.MINUTES.FIVE,
    retry: retryNewsRead,
    enabled: enabled && !!slug && IS_DUTCH_API_CONFIGURED && !!pdsClient,
    initialPageParam: 0,
    async queryFn({pageParam}) {
      try {
        const data = await fetchDutchApi<DutchOutletArticlesResponse>(
          pdsClient!,
          buildDutchApiUrl(
            `/api/outlets/${encodeURIComponent(slug!)}/articles`,
            {
              limit: 30,
              offset: pageParam,
            },
          ),
          {timeoutMs: READ_TIMEOUT_MS},
        )
        return {...data, offset: pageParam}
      } catch (error) {
        logger.error('publicationArticles: failed to load', {
          safeMessage: error,
        })
        throw error
      }
    },
    getNextPageParam: page =>
      page.hasMore && page.articles.length > 0
        ? page.offset + page.articles.length
        : undefined,
  })
}

export const publicationProfileQueryKeyRoot = 'publicationProfile'
const createPublicationProfileQueryKey = (args: {did: string}) =>
  createQueryKey(publicationProfileQueryKeyRoot, args, {persistedVersion: 1})

/**
 * A publication's Bluesky profile, as fresh as Bluesky has it, but kept on
 * the device as well, so a reader coming back sees the page's header at once
 * while the fresh one loads.
 */
export function usePublicationProfile(did: string | undefined) {
  const queryClient = useQueryClient()
  const live = useProfileQuery({did, staleTime: STALE.MINUTES.ONE})
  const key = createPublicationProfileQueryKey({did: did ?? ''})
  const saved = useQuery<app.bsky.actor.defs.ProfileViewDetailed | null>({
    queryKey: key,
    queryFn: () => null,
    enabled: false,
    gcTime: GCTIME.INFINITY,
  })
  /* Writes the fresh profile to the kept copy whenever it changes. */
  useEffect(() => {
    if (live.data) queryClient.setQueryData(key, live.data)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.data, queryClient, did])
  return {
    profile: live.data ?? saved.data ?? undefined,
    /** Bluesky has answered: what the page shows is current. */
    isFresh: !!live.data,
    isError: live.isError && !saved.data,
    refetch: live.refetch,
  }
}

export const publicationCountQueryKeyRoot = 'publicationCount'
const createPublicationCountQueryKey = (args: {slug: string}) =>
  createQueryKey(publicationCountQueryKeyRoot, args, {persistedVersion: 1})

/**
 * The weekly count, kept on the device beside the header, so the facts line
 * doesn't change length when the week's articles arrive.
 */
export function useKeptWeeklyCount(
  slug: string | undefined,
  fresh: {count: number; atLeast: boolean} | undefined,
) {
  const queryClient = useQueryClient()
  const key = createPublicationCountQueryKey({slug: slug ?? ''})
  const saved = useQuery<{count: number; atLeast: boolean} | null>({
    queryKey: key,
    queryFn: () => null,
    enabled: false,
    gcTime: GCTIME.INFINITY,
  })
  const count = fresh?.count
  const atLeast = fresh?.atLeast
  useEffect(() => {
    if (count !== undefined && atLeast !== undefined) {
      queryClient.setQueryData(key, {count, atLeast})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, atLeast, queryClient, slug])
  return fresh ?? saved.data ?? undefined
}

/**
 * The Bluesky accounts that are a publication's own besides its main one:
 * its desks and journalists, as the news service tracks them, up to `max`.
 * Profiles the reader blocked or hid are left out by the caller.
 */
export function usePublicationPeople({
  accounts,
  did,
  max,
}: {
  accounts: readonly string[] | undefined
  /** The publication's own account, which is not one of its people. */
  did: string | undefined
  max?: number
}) {
  const others = (accounts ?? []).filter(account => account !== did)
  const wanted = max === undefined ? others : others.slice(0, max)
  const batches: string[][] = []
  for (let i = 0; i < wanted.length; i += PROFILES_BATCH_SIZE) {
    batches.push(wanted.slice(i, i + PROFILES_BATCH_SIZE))
  }
  const {profiles, isPending, isError, refetch} = useProfilesBatchQueries({
    batches,
  })
  return {
    /** In the service's order. */
    people: wanted.flatMap(account => {
      const profile = profiles.find(
        p => p.did === account || p.handle === account,
      )
      return profile ? [profile] : []
    }),
    total: others.length,
    isPending: batches.length > 0 && isPending,
    isError,
    refetch,
  }
}
