import {createContext, useContext, useMemo} from 'react'
import {hasMutedWord} from '@bsky/sdk/moderation'
import {QueryClient, useQuery} from '@tanstack/react-query'

import {useOnAppStateChange} from '#/lib/appState'
import {useIsBskyTeam} from '#/lib/hooks/useIsBskyTeam'
import {usePreferencesQuery} from '#/state/queries/preferences'
import {useFlagPayload} from '#/analytics/posthog/useFlags'
import {ENABLE_LIVE_EVENTS, IS_DEV, LIVE_EVENTS_URL} from '#/env'
import {useLiveEventPreferences} from '#/features/liveEvents/preferences'
import {
  type LiveEventFeed,
  type LiveEventsWorkerResponse,
} from '#/features/liveEvents/types'
import {getLiveEventFeedUri} from '#/features/liveEvents/utils'
import {useDevMode} from '#/storage/hooks/dev-mode'

const qc = new QueryClient()
const liveEventsQueryKey = ['live-events']

export const DEFAULT_LIVE_EVENTS = {
  feeds: [],
}

async function fetchLiveEvents(): Promise<LiveEventsWorkerResponse | null> {
  try {
    const res = await fetch(`${LIVE_EVENTS_URL}/config`)
    if (!res.ok) return null
    const data = await res.json()
    return data
  } catch {
    return null
  }
}

const Context = createContext<LiveEventsWorkerResponse>(DEFAULT_LIVE_EVENTS)

/**
 * The payload of the PostHog flag `live-events`, in the worker's response
 * shape. Used unless a build opts back in to Bluesky's worker
 * (EXPO_PUBLIC_ENABLE_LIVE_EVENTS=true).
 */
function useRemoteLiveEvents(): LiveEventsWorkerResponse | undefined {
  const payload = useFlagPayload<{feeds?: unknown}>('live-events')
  if (!Array.isArray(payload?.feeds)) return undefined
  return {feeds: payload.feeds.filter(isValidLiveEventFeed)}
}

function isValidLayout(layout: unknown): boolean {
  if (!layout || typeof layout !== 'object') return false
  const l = layout as Record<string, unknown>
  return ['title', 'image', 'overlayColor', 'textColor'].every(
    key => typeof l[key] === 'string',
  )
}

/**
 * The PostHog payload is edited by hand, unlike the worker's response, so a
 * malformed event is dropped rather than crashing the screens that show it.
 */
function isValidLiveEventFeed(feed: unknown): feed is LiveEventFeed {
  if (!feed || typeof feed !== 'object') return false
  const f = feed as Record<string, unknown>
  const layouts = f.layouts as Record<string, unknown> | undefined
  return (
    typeof f.id === 'string' &&
    typeof f.title === 'string' &&
    typeof f.url === 'string' &&
    getLiveEventFeedUri(f.url) !== undefined &&
    isValidLayout(layouts?.wide) &&
    isValidLayout(layouts?.compact)
  )
}

export function Provider({children}: React.PropsWithChildren<{}>) {
  const [isDevMode] = useDevMode()
  const isBskyTeam = useIsBskyTeam()
  const {data: preferences} = usePreferencesQuery()
  const mutedWords = useMemo(
    () => preferences?.moderationPrefs?.mutedWords ?? [],
    [preferences?.moderationPrefs?.mutedWords],
  )

  const remote = useRemoteLiveEvents()
  const {data: workerData, refetch} = useQuery(
    {
      // keep this, prefectching handles initial load
      staleTime: 1000 * 15,
      queryKey: liveEventsQueryKey,
      enabled: ENABLE_LIVE_EVENTS,
      refetchInterval: 1000 * 60 * 5, // refetch every 5 minutes
      async queryFn() {
        return fetchLiveEvents()
      },
    },
    qc,
  )

  useOnAppStateChange(state => {
    if (ENABLE_LIVE_EVENTS && state === 'active') void refetch()
  })
  const data = ENABLE_LIVE_EVENTS ? workerData : remote

  const ctx = useMemo(() => {
    if (!data) return DEFAULT_LIVE_EVENTS
    const skipMuteFilter = isBskyTeam || IS_DEV
    const feeds = data.feeds.filter(f => {
      if (f.preview && !isBskyTeam) return false
      if (!skipMuteFilter && mutedWords.length > 0) {
        const text = [
          f.title,
          f.layouts?.wide?.title,
          f.layouts?.compact?.title,
        ]
          .filter(Boolean)
          .join(' ')
        if (hasMutedWord({mutedWords, text})) return false
      }
      return true
    })
    return {
      ...data,
      // only one at a time for now, unless bsky team and dev mode
      feeds: isBskyTeam && isDevMode ? feeds : feeds.slice(0, 1),
    }
  }, [data, isBskyTeam, isDevMode, mutedWords])

  return <Context.Provider value={ctx}>{children}</Context.Provider>
}

export async function prefetchLiveEvents() {
  if (!ENABLE_LIVE_EVENTS) return
  const data = await fetchLiveEvents()
  if (data) {
    qc.setQueryData(liveEventsQueryKey, data)
  }
}

export function useLiveEvents() {
  const ctx = useContext(Context)
  if (!ctx) {
    throw new Error('useLiveEventsContext must be used within a Provider')
  }
  return ctx
}

export function useUserPreferencedLiveEvents() {
  const events = useLiveEvents()
  const {data, isLoading} = useLiveEventPreferences()
  if (isLoading) return DEFAULT_LIVE_EVENTS
  const {hideAllFeeds, hiddenFeedIds} = data
  return {
    ...events,
    feeds: hideAllFeeds
      ? []
      : events.feeds.filter(f => {
          const hidden = f?.id ? hiddenFeedIds.includes(f?.id || '') : false
          return !hidden
        }),
  }
}

export function useActiveLiveEventFeedUris() {
  const {feeds} = useLiveEvents()

  return new Set(
    feeds
      .map(f => getLiveEventFeedUri(f.url))
      .filter((uri): uri is string => uri !== undefined),
  )
}
