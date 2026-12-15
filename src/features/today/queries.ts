import {useQueries} from '@tanstack/react-query'

import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useMaybePdsClient} from '#/state/session'
import {
  buildDutchApiUrl,
  DUTCH_WORLD_SCOPE,
  IS_DUTCH_API_CONFIGURED,
} from '#/features/news/dutch/config'
import {fetchDutchApi} from '#/features/news/dutch/queries'
import {
  type DutchThread,
  type DutchThreadsResponse,
} from '#/features/news/dutch/types'
import {isNewsBadRequestError, retryNewsRead} from '#/features/stories/errors'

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
export const createTodayStoriesQueryKey = (args: TodayListParams) =>
  createQueryKey(todayStoriesQueryKeyRoot, args)

/**
 * Several story lists for one Today edition, in the order asked, each
 * `undefined` until it loads and `[]` if it fails, so one list going wrong
 * leaves its section out rather than holding up the page.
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
  const results = useQueries({
    queries: lists.map(
      ({
        sort,
        theme,
        country,
        lang,
        boost,
        outlet,
        minOutlets,
        days,
        limit = 20,
      }) => {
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
          queryKey: createTodayStoriesQueryKey(params),
          staleTime: STALE.MINUTES.FIVE,
          retry: retryNewsRead,
          enabled: enabled && IS_DUTCH_API_CONFIGURED && !!pdsClient,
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
                )
              ).threads
            try {
              return await read(params)
            } catch (error) {
              /*
               * The reader's personalisation must never blank the page: a
               * follow or language the service rejects (EUR-806) costs the
               * list its personal touch, not its stories.
               */
              if (!isNewsBadRequestError(error) || (!boost && !lang)) {
                throw error
              }
              logger.warn('todayStories: personalisation rejected', {
                safeMessage: error,
              })
              return read({...params, boost: undefined, lang: undefined})
            }
          },
        }
      },
    ),
  })
  return {
    /** False when the news service can't be read: no account signed in. */
    available: IS_DUTCH_API_CONFIGURED && !!pdsClient,
    lists: results.map((result): DutchThread[] | undefined =>
      result.isError ? [] : result.data,
    ),
    isRefetching: results.some(result => result.isRefetching),
    /** When the newest list last loaded; undefined until one has. */
    updatedAt:
      Math.max(0, ...results.map(result => result.dataUpdatedAt)) || undefined,
    refetch: () => Promise.all(results.map(result => result.refetch())),
    /** True when every list failed: the page shows an error instead. */
    allFailed: results.length > 0 && results.every(result => result.isError),
    firstError: results.find(result => result.error)?.error,
  }
}
