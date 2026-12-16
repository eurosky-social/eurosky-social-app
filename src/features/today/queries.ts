import {useState} from 'react'
import {
  type QueryClient,
  useQueries,
  useQueryClient,
} from '@tanstack/react-query'

import {logger} from '#/logger'
import {GCTIME, STALE} from '#/state/queries'
import {createQueryKey, isQueryPersisted} from '#/state/queries/util'
import {useMaybePdsClient} from '#/state/session'
import {
  buildDutchApiUrl,
  DUTCH_WORLD_SCOPE,
  IS_DUTCH_API_CONFIGURED,
} from '#/features/news/dutch/config'
import {DutchTimeoutError} from '#/features/news/dutch/errors'
import {fetchDutchApi} from '#/features/news/dutch/queries'
import {
  type DutchThread,
  type DutchThreadsResponse,
} from '#/features/news/dutch/types'
import {isNewsBadRequestError, retryNewsRead} from '#/features/stories/errors'
import {useSlow} from '#/features/stories/slow'

/** Stories only, covered by two or more outlets, as on the Stories tab. */
const STORY_FILTERS = {
  scope: DUTCH_WORLD_SCOPE,
  kind: 'story',
  minOutlets: 2,
} as const

export type TodayListParams = {
  sort: 'burst' | 'discussed'
  theme?: string
  /** ISO 3166-1 alpha-2: stories its outlets covered. */
  country?: string
  /** The reader's news languages, comma separated, for each story's lead. */
  lang?: string
  /**
   * DIDs of the outlets the reader follows, comma separated and sorted: the
   * service marks stories they covered as `boosted`.
   */
  boost?: string
  /** DIDs of outlets, comma separated: only stories one of them covered. */
  outlet?: string
  /** Fewest outlets a story needs: two unless given. */
  minOutlets?: number
  days?: number
  limit?: number
}

export const todayStoriesQueryKeyRoot = 'todayStories'
export const createTodayStoriesQueryKey = (
  args: TodayListParams,
  {persist = false}: {persist?: boolean} = {},
) =>
  createQueryKey(
    todayStoriesQueryKeyRoot,
    args,
    persist ? {persistedVersion: 1} : {},
  )

/** Lists read from the news service at the same time, after the first. */
const TODAY_LISTS_AT_ONCE = 4

/*
 * How long a read lifting followed publications may take before the list is
 * read without the lift, and how long that plain read may take. The plain
 * read gets longer than the service's usual limit: a slow answer beats an
 * empty page, and the service does the work either way.
 */
const BOOSTED_READ_TIMEOUT_MS = 8_000
const PLAIN_READ_TIMEOUT_MS = 20_000

/*
 * How long an edition stays in memory once Today is left, so coming back
 * shows it at once while it refreshes, and a failed refresh keeps it.
 */
const EDITION_GC_TIME = 60 * 60 * 1000

/*
 * Set for the rest of the session when a read lifting followed publications
 * timed out, so the page doesn't wait on the same slow read for every list.
 */
let boostTooSlow = false

/**
 * Several story lists for one Today edition, in the order asked, each
 * `undefined` until it loads and `[]` if it fails, so one list going wrong
 * leaves its section out rather than holding up the page. A list that loaded
 * once keeps its stories when a refresh fails.
 *
 * The first list (Top stories) is also kept across restarts. Until it loads,
 * or when it fails, the last Top stories the reader had stand in, even ones
 * read with other preferences, so the page shows stories rather than a
 * spinner. When it fails the rest are not asked for: the service was too slow
 * for the list that matters most, and a dozen more reads would only add to
 * the load. Trying again starts from it.
 */
export function useTodayStoryLists(
  lists: TodayListParams[],
  {
    enabled = true,
  }: {
    /** False while what the lists depend on is still loading. */
    enabled?: boolean
  } = {},
) {
  const pdsClient = useMaybePdsClient()
  const queryClient = useQueryClient()
  /*
   * How many lists may load so far. Asking the news service for every list
   * at once made each answer slow enough to time out, so the first list
   * (Top stories) loads alone, then the rest a few at a time, in page order.
   * When the lists change, such as when the reader follows a publication,
   * loading starts again from the first: otherwise every changed list was
   * asked for at once, and timed out together.
   */
  const signature = JSON.stringify(lists)
  const [stage, setStage] = useState({signature, open: 1})
  const open = stage.signature === signature ? stage.open : 1
  const results = useQueries({
    queries: lists.map(
      (
        {
          sort,
          theme,
          country,
          lang,
          boost,
          outlet,
          minOutlets,
          days,
          limit = 20,
        },
        index,
      ) => {
        const params = {
          sort,
          theme,
          country,
          lang,
          boost,
          outlet,
          minOutlets: minOutlets ?? STORY_FILTERS.minOutlets,
          days,
          limit,
        }
        return {
          queryKey: createTodayStoriesQueryKey(params, {persist: index === 0}),
          staleTime: STALE.MINUTES.FIVE,
          /* Kept across restarts it must not be dropped from memory first. */
          gcTime: index === 0 ? GCTIME.INFINITY : EDITION_GC_TIME,
          /*
           * A read that timed out is not asked again: the retry would add to
           * the load that made it slow. The boost fallback is its one retry.
           */
          retry: (failureCount: number, error: unknown) =>
            !(error instanceof DutchTimeoutError) &&
            retryNewsRead(failureCount, error),
          enabled:
            enabled && index < open && IS_DUTCH_API_CONFIGURED && !!pdsClient,
          async queryFn() {
            const read = async (query: typeof params) =>
              (
                await fetchDutchApi<DutchThreadsResponse>(
                  pdsClient!,
                  buildDutchApiUrl('/api/threads', {
                    ...STORY_FILTERS,
                    ...query,
                    offset: 0,
                  }),
                  {
                    timeoutMs: query.boost
                      ? BOOSTED_READ_TIMEOUT_MS
                      : PLAIN_READ_TIMEOUT_MS,
                  },
                )
              ).threads
            try {
              /* Once a lifted read was too slow, the rest skip the lift. */
              return await read(
                boostTooSlow ? {...params, boost: undefined} : params,
              )
            } catch (error) {
              /*
               * The reader's personalisation must never blank the page: a
               * follow or language the service rejects (EUR-806) costs the
               * list its personal touch, not its stories.
               */
              if (isNewsBadRequestError(error) && (boost || lang)) {
                logger.warn('todayStories: personalisation rejected', {
                  safeMessage: error,
                })
                return read({...params, boost: undefined, lang: undefined})
              }
              /*
               * Lifting many followed publications (`boost`) can make the
               * service too slow to answer. Read the list without the lift,
               * keeping the reader's languages, which are a strict filter.
               */
              if (error instanceof DutchTimeoutError && boost) {
                boostTooSlow = true
                logger.warn('todayStories: boosted read timed out', {
                  safeMessage: error,
                })
                return read({...params, boost: undefined})
              }
              throw error
            }
          },
        }
      },
    ),
  })
  /* Done for now: answered or failed, and not asking again. */
  const done = (result: (typeof results)[number]) =>
    (result.isSuccess || result.isError) && result.fetchStatus !== 'fetching'
  const settled = results.filter(done).length
  /* No stories of its own, and none coming: the read failed. */
  const failed = results.map(
    result =>
      result.isError &&
      result.data === undefined &&
      result.fetchStatus !== 'fetching',
  )
  /* Top stories failed with none of its own: the rest wait for a retry. */
  const topFailed = failed[0] === true
  /*
   * A stored Top stories list shows at once but is refreshed first, alone,
   * before the rest are asked for, and only if it has stories.
   */
  const nextOpen =
    results[0] && done(results[0]) && !topFailed
      ? Math.min(lists.length, settled + TODAY_LISTS_AT_ONCE)
      : 1
  /* Adjusting state while rendering, as React recommends over an effect. */
  if (stage.signature !== signature || nextOpen > stage.open) {
    setStage({signature, open: Math.max(open, nextOpen)})
  }

  /* The last Top stories, standing in until this edition's arrive. */
  const lastTop =
    results[0] && results[0].data === undefined
      ? lastTopStories(queryClient)
      : undefined
  /*
   * Still to arrive: no stories yet, not failed, and not held back behind a
   * Top stories that failed.
   */
  const pending = results.filter(
    (result, index) =>
      result.data === undefined && !failed[index] && !(topFailed && index > 0),
  ).length
  const slow = useSlow(pending > 0)

  return {
    /** False when the news service can't be read: no account signed in. */
    available: IS_DUTCH_API_CONFIGURED && !!pdsClient,
    lists: results.map((result, index): DutchThread[] | undefined => {
      if (result.data !== undefined) return result.data
      if (index === 0) return lastTop?.stories ?? (topFailed ? [] : undefined)
      return failed[index] || topFailed ? [] : undefined
    }),
    isRefetching: results.some(result => result.isRefetching),
    /** When the newest list shown last loaded; undefined until one has. */
    updatedAt:
      Math.max(
        0,
        lastTop?.updatedAt ?? 0,
        ...results.map(result => result.dataUpdatedAt),
      ) || undefined,
    /**
     * Asks again for the lists that failed, and only those, the first alone
     * and then a few at a time, as on first load.
     */
    retryFailed: async () => {
      const [first, ...rest] = results.filter(result => result.isError)
      if (first) await first.refetch()
      for (let i = 0; i < rest.length; i += TODAY_LISTS_AT_ONCE) {
        await Promise.all(
          rest
            .slice(i, i + TODAY_LISTS_AT_ONCE)
            .map(result => result.refetch()),
        )
      }
    },
    /** True while some lists have not arrived yet. */
    loading: pending > 0,
    /** True once the edition has been loading for a while. */
    slow,
    /** How many lists failed with nothing to show: their sections are missing. */
    failedCount: failed.filter(Boolean).length,
    /**
     * True when a list kept its earlier stories because asking again failed,
     * or Top stories failed and the last ones stand in: the page shows an
     * older edition.
     */
    refreshFailed:
      (topFailed && !!lastTop) ||
      results.some(result => result.isError && result.data !== undefined),
    /**
     * True when Top stories failed and there are no earlier ones: nothing is
     * coming, and the page shows an error instead.
     */
    allFailed: topFailed && !lastTop,
    firstError: results.find(result => result.error)?.error,
  }
}

/**
 * The newest Top stories this account has, whatever preferences they were
 * read with: Top stories is the only Today list kept across restarts, so the
 * only one whose key carries a persisted version.
 */
function lastTopStories(
  queryClient: QueryClient,
): {stories: DutchThread[]; updatedAt: number} | undefined {
  let last: {stories: DutchThread[]; updatedAt: number} | undefined
  for (const query of queryClient
    .getQueryCache()
    .findAll({queryKey: [todayStoriesQueryKeyRoot]})) {
    const stories = query.state.data as DutchThread[] | undefined
    if (!stories || !isQueryPersisted(query.queryKey)) continue
    if (!last || query.state.dataUpdatedAt > last.updatedAt) {
      last = {stories, updatedAt: query.state.dataUpdatedAt}
    }
  }
  return last
}
