import {useQuery} from '@tanstack/react-query'

import {
  moderationOptsOverrideContext,
  useModerationOpts,
} from '#/state/preferences/moderation-opts'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {ENABLE_NEWS_TOPICS} from '#/env'
import {fetchNewsLabels, NEWS_LABELER_DID} from './labels'

export * from './labels'

/**
 * Applies the news labeler to the posts below it, as if the viewer subscribed
 * to it with its default settings. A viewer who does subscribe keeps their own
 * settings for it.
 */
export function NewsLabelerProvider({children}: {children: React.ReactNode}) {
  const moderationOpts = useModerationOpts()
  /*
   * The app's label definitions always include topic labelers (see
   * `useLabelDefinitionsQuery`), so only the moderation settings change here.
   */
  const isDescribed = !!moderationOpts?.labelDefs?.[NEWS_LABELER_DID]
  const isSubscribed = !!moderationOpts?.prefs.labelers.some(
    labeler => labeler.did === NEWS_LABELER_DID,
  )
  if (!ENABLE_NEWS_TOPICS || !moderationOpts || !isDescribed || isSubscribed) {
    return children
  }

  return (
    <moderationOptsOverrideContext.Provider
      value={{
        ...moderationOpts,
        prefs: {
          ...moderationOpts.prefs,
          labelers: [
            ...moderationOpts.prefs.labelers,
            {did: NEWS_LABELER_DID, labels: {}},
          ],
        },
      }}>
      {children}
    </moderationOptsOverrideContext.Provider>
  )
}

/** {@link fetchNewsLabels} as a query, shared by every caller of the same posts. */
export function useNewsLabelsQuery({uris: unsorted}: {uris: string[]}) {
  /* Sorted, so callers that order the same posts differently share a fetch. */
  const uris = Array.from(new Set(unsorted)).sort()
  return useQuery({
    queryKey: createQueryKey('newsLabels', {uris}),
    staleTime: STALE.MINUTES.FIVE,
    enabled: ENABLE_NEWS_TOPICS && uris.length > 0,
    /*
     * The URIs grow as replies load. Keep showing the labels already fetched
     * meanwhile, so they do not blink out with each new key.
     */
    placeholderData: previous => previous,
    queryFn: () => fetchNewsLabels(uris),
  })
}
