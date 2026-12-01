import {useQueries, useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {buildFeedFetchUrl, PODCAST_PROXY_URL} from './config'
import {refreshSubscription} from './library'
import {parsePodcastFeed} from './parse'
import {type PodcastFeed, type PodcastTrack} from './types'

export const createPodcastFeedQueryKey = (args: {feedUrl: string}) =>
  createQueryKey('podcastFeed', args)

/**
 * The show is a podcast, but not one Apple Podcasts lists, and the player
 * shows only those: a light guard against feeds made up to be shown here.
 */
export class ShowNotListedError extends Error {
  constructor() {
    super('Show not listed')
    this.name = 'ShowNotListedError'
  }
}

async function fetchPodcastFeed(feedUrl: string): Promise<PodcastFeed> {
  const res = await fetch(buildFeedFetchUrl(feedUrl), {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.8',
    },
  })
  // The proxy only serves shows that Apple Podcasts lists (see its README).
  if (res.status === 403 && PODCAST_PROXY_URL) {
    const body = (await res.json().catch(() => null)) as {error?: string} | null
    if (body?.error === 'Show not listed') throw new ShowNotListedError()
  }
  if (!res.ok) throw new Error(`Feed answered ${res.status}`)
  const feed = parsePodcastFeed(await res.text(), feedUrl)
  // A followed show's card follows its feed: a new cover, a new name.
  refreshSubscription(feed.show)
  return feed
}

function podcastFeedQueryOptions({
  feedUrl,
  enabled = true,
}: {
  feedUrl: string
  enabled?: boolean
}) {
  return {
    queryKey: createPodcastFeedQueryKey({feedUrl}),
    queryFn: () => fetchPodcastFeed(feedUrl),
    staleTime: STALE.MINUTES.THIRTY,
    enabled: enabled && !!feedUrl,
    retry: 1,
  }
}

/** A show and its newest episodes, read from its feed. */
export function usePodcastFeedQuery({
  feedUrl,
  enabled,
}: {
  feedUrl: string
  enabled?: boolean
}) {
  return useQuery(podcastFeedQueryOptions({feedUrl, enabled}))
}

/**
 * The newest episodes across several shows, newest first. A show whose feed
 * cannot be read contributes nothing. `isLoading` holds until every feed has
 * answered one way or the other.
 */
export function useLatestEpisodesQuery({
  feedUrls,
  perShow = 3,
  total = 12,
  enabled = true,
}: {
  feedUrls: string[]
  /** How many of one show's episodes may appear, so a daily show cannot fill the list. */
  perShow?: number
  total?: number
  enabled?: boolean
}) {
  const results = useQueries({
    queries: feedUrls.map(feedUrl =>
      podcastFeedQueryOptions({feedUrl, enabled}),
    ),
  })

  const tracks: PodcastTrack[] = []
  for (const result of results) {
    if (!result.data) continue
    tracks.push(
      ...result.data.episodes
        .slice(0, perShow)
        .map(episode => toTrack(episode, result.data)),
    )
  }
  tracks.sort((x, y) =>
    (y.publishedAt ?? '').localeCompare(x.publishedAt ?? ''),
  )

  return {
    tracks: tracks.slice(0, total),
    isLoading: results.some(r => r.isLoading),
  }
}

/** An episode with the bits of its show the player draws. */
export function toTrack(
  episode: PodcastFeed['episodes'][number],
  feed: PodcastFeed,
): PodcastTrack {
  return {
    ...episode,
    showTitle: feed.show.title,
    showImageUrl: feed.show.imageUrl,
  }
}
