import {keepPreviousData, useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {PODCAST_PROXY_URL} from './config'
import {normalizeFeedUrl} from './parse'

/**
 * Search for shows by name.
 *
 * With the feed proxy configured (always, on web) the search goes through it,
 * so the directory sees the proxy and the words searched for, not the
 * listener. The proxy asks Podcast Index when it holds a key for it, and
 * fyyd.de otherwise. Podcast Index signs every request with a secret, so it
 * can only be reached through the proxy: a native build with no proxy
 * configured asks fyyd directly.
 */

/** Which directory answered. Podcast Index asks to be credited. */
export type DirectorySource = 'podcastindex' | 'fyyd'

export type DirectoryResults = {
  shows: DirectoryShow[]
  source: DirectorySource
}

/** A show as a search finds it: enough to draw a row and open the show. */
export type DirectoryShow = {
  feedUrl: string
  title: string
  author?: string
  imageUrl?: string
  language?: string
}

const FYYD_URL = 'https://api.fyyd.de/0.2/search/podcast'
const SEARCH_COUNT = 25
/** Shortest search sent. One letter matches half the directory. */
export const MIN_SEARCH_LENGTH = 2

export const createPodcastSearchQueryKey = (args: {term: string}) =>
  createQueryKey('podcastSearch', args)

export function usePodcastSearchQuery({term}: {term: string}) {
  const cleaned = term.trim().slice(0, 100)
  return useQuery({
    queryKey: createPodcastSearchQueryKey({term: cleaned.toLowerCase()}),
    queryFn: () => searchPodcasts(cleaned),
    enabled: cleaned.length >= MIN_SEARCH_LENGTH,
    staleTime: STALE.MINUTES.FIVE,
    // Keep the last results on screen while the next letters are looked up.
    placeholderData: keepPreviousData,
    retry: 1,
  })
}

async function searchPodcasts(term: string): Promise<DirectoryResults> {
  if (PODCAST_PROXY_URL) {
    const res = await fetch(
      `${PODCAST_PROXY_URL}?search=${encodeURIComponent(term)}`,
      {headers: {Accept: 'application/json'}},
    )
    if (!res.ok) throw new Error(`Search answered ${res.status}`)
    const body = (await res.json()) as {shows?: unknown; source?: unknown}
    return {
      shows: readShows(body.shows),
      source: body.source === 'podcastindex' ? 'podcastindex' : 'fyyd',
    }
  }

  const url = `${FYYD_URL}?term=${encodeURIComponent(term)}&count=${SEARCH_COUNT}`
  const res = await fetch(url, {headers: {Accept: 'application/json'}})
  if (!res.ok) throw new Error(`Directory answered ${res.status}`)
  const body = (await res.json()) as {data?: unknown}
  return {shows: readDirectoryRows(body.data), source: 'fyyd'}
}

/** fyyd's own rows, as the proxy would have returned them. */
export function readDirectoryRows(rows: unknown): DirectoryShow[] {
  if (!Array.isArray(rows)) return []
  return readShows(
    rows.map((row: Record<string, unknown> | null) => ({
      feedUrl: row?.xmlURL,
      title: row?.title,
      author: row?.author,
      // The show's own cover: the directory's thumbnails refuse outside pages.
      imageUrl: row?.imgURL,
      language: row?.language,
    })),
  )
}

/**
 * Check what came back before drawing it or opening it: each show needs a
 * web feed address and a name, and is listed once.
 */
function readShows(value: unknown): DirectoryShow[] {
  if (!Array.isArray(value)) return []
  const shows: DirectoryShow[] = []
  const seen = new Set<string>()
  for (const item of value as (Record<string, unknown> | null)[]) {
    const feedUrl =
      typeof item?.feedUrl === 'string' ? normalizeFeedUrl(item.feedUrl) : ''
    const title = typeof item?.title === 'string' ? item.title.trim() : ''
    if (!feedUrl || !title || seen.has(feedUrl)) continue
    seen.add(feedUrl)
    shows.push({
      feedUrl,
      title,
      author: text(item?.author),
      imageUrl: text(item?.imageUrl),
      language: text(item?.language),
    })
  }
  return shows
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}
