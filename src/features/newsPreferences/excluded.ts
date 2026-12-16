import {useNewsFeedPrefsQuery} from '#/features/newsFeed/state/prefs'

/**
 * Publications the reader unticked in Mu Social's news tab (`excludedDids`
 * in the shared `app.bsky.news.prefs`), by DID. Mu News leaves them out of
 * the reader's own pages: Today, Watch, Latest and the Publications rows.
 * Stories and story pages stay the same for every reader, and search and
 * the full list of publications still find them (Barry, 2026-12-16).
 * Empty when signed out.
 */
export function useExcludedPublications(): ReadonlySet<string> {
  const {data} = useNewsFeedPrefsQuery()
  return new Set(data?.excludedDids ?? [])
}

/**
 * True while the reader's unticked publications are still being read, so a
 * page that leaves them out can wait rather than load twice.
 */
export function useExcludedPublicationsLoading(): boolean {
  return useNewsFeedPrefsQuery().isLoading
}
