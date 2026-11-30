import {useEffect} from 'react'

/** Most pages fetched in a row on our own that leave nothing to show. */
export const MAX_EMPTY_PAGES = 5

/**
 * Whether to fetch the next page on the viewer's behalf. A list whose pages
 * so far leave nothing to show (everyone filtered out, say) can't reach its
 * end, so nothing else would. Stops after `MAX_EMPTY_PAGES` pages. A cursor
 * that repeats ends the list in `getNextPage`.
 */
export function shouldFillEmptyList({
  isEmpty,
  hasNextPage,
  isFetching,
  hasError,
  pageParams,
}: {
  isEmpty: boolean
  hasNextPage: boolean
  isFetching: boolean
  hasError: boolean
  /** The cursors of the pages so far, the first being undefined. */
  pageParams: unknown[]
}): boolean {
  if (!isEmpty || !hasNextPage || isFetching || hasError) return false
  return pageParams.length < MAX_EMPTY_PAGES
}

/**
 * The cursor of the next page, unless the index gave it before: a cursor that
 * repeats would fetch the same pages forever.
 */
export function getNextPage(
  page: {cursor?: string},
  _pages: unknown,
  _lastPageParam: unknown,
  pageParams: unknown[],
): string | undefined {
  return page.cursor && !pageParams.includes(page.cursor)
    ? page.cursor
    : undefined
}

/** Fetches the next page while `shouldFillEmptyList` says to. */
export function useFillEmptyList(
  args: Parameters<typeof shouldFillEmptyList>[0],
  fetchNextPage: () => unknown,
) {
  const shouldFetch = shouldFillEmptyList(args)
  useEffect(() => {
    if (shouldFetch) void fetchNextPage()
  }, [shouldFetch, fetchNextPage])
  return shouldFetch
}
