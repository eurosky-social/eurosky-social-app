import {type Client, lexToJson} from '@atproto/lex'
import {type AtIdentifierString, isValidDid} from '@atproto/syntax'
import {useLingui} from '@lingui/react/macro'
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {isNetworkError} from '#/lib/strings/errors'
import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {useResolveDidQuery} from '#/state/queries/resolve-uri'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient, usePdsClient, useSession} from '#/state/session'
import * as Toast from '#/components/Toast'
import {app, com} from '#/lexicons'
import {getEvent, listEvents, listRsvps} from './api'
import {
  EVENT_ATTENDEES_SHOWN,
  EVENT_RSVPS_PAGE_SIZE,
  EVENTS_DISCOVER_MIN_RSVPS,
  EVENTS_PAGE_SIZE,
  RSVP_NSID,
} from './config'
import {type EventsDiscoverPage} from './discover'
import {isEventsDiscoverEnabled} from './flag'
import {getEventRecordFromPds, resolveHostPds} from './hostPds'
import {type EventRef, makeEventUri, parseEventUri} from './links'
import {
  eventRsvpsQueryKeyRoot,
  eventsDiscoverQueryKeyRoot,
} from './profileCache'
import {
  applyRsvpChange,
  collectViewerRsvps,
  planRsvpWrite,
  resolveViewerRsvps,
  type RSVP_GOING,
  type RSVP_INTERESTED,
  type RsvpEntry,
} from './rsvp'
import {
  combineEventSources,
  EventNotFoundError,
  type StoredEvent,
} from './source'
import {
  type EventData,
  type EventRecord,
  type RsvpStatus,
  type ViewerRsvp,
  type ViewerRsvps,
} from './types'
import {getNextPage} from './useFillEmptyList'

const eventQueryKeyRoot = 'event'
const eventHostPdsQueryKeyRoot = 'eventHostPds'
const viewerEventRsvpsQueryKeyRoot = 'viewerEventRsvps'

export const createEventQueryKey = (args: {uri: string}) =>
  createQueryKey(eventQueryKeyRoot, args)

export const createViewerEventRsvpsQueryKey = (args: {did?: string}) =>
  createQueryKey(viewerEventRsvpsQueryKeyRoot, args)

export const createEventRsvpsQueryKey = (args: {
  uri: string
  status: RsvpStatus
}) => createQueryKey(eventRsvpsQueryKeyRoot, args)

export type EventsDiscoverSort = 'soonest' | 'popular'

export const createEventsDiscoverQueryKey = (args: {
  sort: EventsDiscoverSort
  search: string
  startsAtMin: string
}) => createQueryKey(eventsDiscoverQueryKeyRoot, args)

/**
 * Reads the record from the host's own PDS. The PDS endpoint is cached: it
 * rarely changes and resolving it takes a DID document fetch.
 */
async function getStoredEvent(
  queryClient: QueryClient,
  did: string,
  rkey: string,
  signal?: AbortSignal,
): Promise<StoredEvent> {
  const pds = await queryClient.fetchQuery({
    queryKey: createQueryKey(eventHostPdsQueryKeyRoot, {did}),
    queryFn: ({signal: pdsSignal}) => resolveHostPds(did, pdsSignal),
    staleTime: STALE.HOURS.ONE,
    retry: false,
  })
  const res = await getEventRecordFromPds(pds, did, rkey, signal)
  /*
   * The client decodes blob refs into CID objects. Back to plain JSON, the
   * form the index serves and the cache can store.
   */
  return {cid: res.cid, value: lexToJson(res.value)}
}

/**
 * How long to wait for the slower of the index and the host's PDS once the
 * other has the event. Past that the event shows with what has loaded, and
 * the late answer is merged in when it comes.
 */
export const EVENT_SOURCE_GRACE_MS = 1500

/** Stands in for a source that hasn't answered in time. */
class SourcePendingError extends Error {
  constructor() {
    super('Still loading')
    this.name = 'SourcePendingError'
  }
}

function track<T>(promise: Promise<T>) {
  const state: {result?: PromiseSettledResult<T>} = {}
  const settled = promise.then(
    value => {
      state.result = {status: 'fulfilled', value}
    },
    (reason: unknown) => {
      state.result = {status: 'rejected', reason}
    },
  )
  const fulfilled = settled.then(() =>
    state.result?.status === 'fulfilled' ? undefined : new Promise(() => {}),
  )
  return {state, settled, fulfilled}
}

/** Counts fetches per event, so a late answer never overwrites a newer one. */
const eventFetchCounts = new Map<string, number>()

/**
 * One event, from the events index and the host's PDS side by side; see
 * `combineEventSources`. Waits while `uri` is undefined, e.g. until a handle
 * in a link has resolved. Once either source has the event, the other gets
 * `EVENT_SOURCE_GRACE_MS` before the event shows without it.
 */
export function useEventQuery({uri}: {uri?: string}) {
  const queryClient = useQueryClient()
  return useQuery<EventData>({
    queryKey: createEventQueryKey({uri: uri ?? ''}),
    enabled: !!uri,
    queryFn: async ({signal, queryKey}) => {
      const ref = parseEventUri(uri!)
      if (!ref) throw new EventNotFoundError()
      const {did, rkey} = ref
      const fetchCount = (eventFetchCounts.get(uri!) ?? 0) + 1
      eventFetchCounts.set(uri!, fetchCount)

      const indexed = track(
        getEvent({uri: uri!, hydrateRsvps: EVENT_ATTENDEES_SHOWN}, signal),
      )
      const stored = track(getStoredEvent(queryClient, did, rkey, signal))
      const both = Promise.all([indexed.settled, stored.settled])

      await Promise.race([both, indexed.fulfilled, stored.fulfilled])
      let timer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([
        both,
        new Promise(resolve => {
          timer = setTimeout(resolve, EVENT_SOURCE_GRACE_MS)
        }),
      ])
      clearTimeout(timer)

      const pending: PromiseRejectedResult = {
        status: 'rejected',
        reason: new SourcePendingError(),
      }
      const combine = () =>
        combineEventSources(
          {uri: uri!, did, rkey},
          indexed.state.result ?? pending,
          stored.state.result ?? pending,
        )
      const data = combine()
      if (!indexed.state.result || !stored.state.result) {
        void both.then(() => {
          if (signal.aborted || eventFetchCounts.get(uri!) !== fetchCount) {
            return
          }
          try {
            queryClient.setQueryData<EventData>(queryKey, combine())
          } catch {
            // E.g. the host's PDS says it's gone: let the query find out.
            void queryClient.invalidateQueries({queryKey, exact: true})
          }
        })
      }
      return data
    },
    staleTime: STALE.MINUTES.ONE,
    retry: (count, error) => error.name !== 'EventNotFoundError' && count < 2,
  })
}

/**
 * The event a link or route points to, resolving a handle first. `ref` must
 * come from `parseEventUrl` or `toEventRef`. Returns the host's `did` with the
 * URI, so callers never need to parse the URI back.
 */
export function useEventByRefQuery(ref: EventRef | undefined) {
  const {
    data: resolvedDid,
    error: resolveError,
    refetch: refetchDid,
  } = useResolveDidQuery(ref?.actor)
  // The AppView's answer is checked too: it ends up in an AT-URI.
  const uri =
    resolvedDid && ref ? makeEventUri(resolvedDid, ref.rkey) : undefined
  const isValid = !uri || !!parseEventUri(uri)
  const query = useEventQuery({uri: isValid ? uri : undefined})
  return {
    ...query,
    uri: isValid ? uri : undefined,
    did: isValid ? resolvedDid || undefined : undefined,
    resolveError: resolveError ?? (isValid ? null : new EventNotFoundError()),
    // Until the handle resolves there is no event to refetch.
    refetch: (): Promise<unknown> => (uri ? query.refetch() : refetchDid()),
  }
}

/**
 * Seeds the cache for a single event with the record a list already has, so
 * its page renders straight away. It is marked stale, so the page still checks
 * the host's PDS.
 */
export function usePrecacheEvent() {
  const queryClient = useQueryClient()
  return (event: EventRecord) => {
    const key = createEventQueryKey({uri: event.uri})
    if (queryClient.getQueryData(key)) return
    queryClient.setQueryData<EventData>(
      key,
      {...event, counted: true},
      {updatedAt: 0},
    )
  }
}

/** Upper bound on the pages of the viewer's RSVP records we read. */
const VIEWER_RSVPS_MAX_PAGES = 10

/**
 * All of the signed-in user's RSVPs, read from their own repo rather than the
 * index, which lags behind writes and other apps.
 */
export function useViewerEventRsvpsQuery<T = ViewerRsvps>({
  select,
}: {
  select?: (data: ViewerRsvps) => T
} = {}) {
  const pdsClient = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did

  return useQuery({
    queryKey: createViewerEventRsvpsQueryKey({did}),
    enabled: !!did,
    queryFn: async ({signal}) => {
      const collected: Record<string, RsvpEntry[]> = {}
      let cursor: string | undefined
      let pages = 0
      do {
        const res = await pdsClient.call(
          com.atproto.repo.listRecords,
          {
            repo: did as AtIdentifierString,
            collection: RSVP_NSID,
            limit: 100,
            cursor,
          },
          {signal},
        )
        collectViewerRsvps(res.records, collected)
        cursor = res.cursor
      } while (cursor && ++pages < VIEWER_RSVPS_MAX_PAGES)
      return resolveViewerRsvps(collected)
    },
    select,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/** The signed-in user's RSVP to one event, if any. */
export function useViewerEventRsvp(eventUri: string | undefined) {
  return useViewerEventRsvpsQuery({
    select: rsvps => (eventUri ? rsvps[eventUri] : undefined),
  })
}

type DiscoverData = InfiniteData<EventsDiscoverPage>

const eventRsvpMutationKeyRoot = 'eventRsvpWrite'

/**
 * A run of writes to one event's RSVP, from the first press until the last
 * queued write is done.
 */
type RsvpWriteRun = {
  /**
   * Keys of the viewer's RSVP records to the event as last written. Writes
   * plan from these, not from the cache, which already shows the status the
   * viewer last asked for.
   */
  rkeys: string[]
  /** Whether any write in the run failed. */
  failed: boolean
}

const rsvpWriteRuns = new Map<string, RsvpWriteRun>()

/**
 * Sets the signed-in user's RSVP to the event at `eventUri`, or removes it
 * when `next` is null. Updates the viewer's RSVPs and the cached event and
 * lists optimistically, and writes the result through without refetching: the
 * index hasn't seen the write yet and would undo the counts.
 *
 * Writes to one event run one at a time, in order, across every component
 * that uses this hook, so quick presses or the same event in two places can't
 * leave two records.
 */
export function useEventRsvpMutation(eventUri: string) {
  const pdsClient = usePdsClient()
  const queryClient = useQueryClient()
  const {currentAccount} = useSession()
  const {t: l} = useLingui()
  const did = currentAccount?.did
  const viewerKey = createViewerEventRsvpsQueryKey({did})
  const eventKey = createEventQueryKey({uri: eventUri})
  const mutationKey = [eventRsvpMutationKeyRoot, did, eventUri]
  const runKey = JSON.stringify(mutationKey)
  /** Writes to the event not yet finished, the current one included. */
  const countPending = () => queryClient.isMutating({mutationKey, exact: true})

  const setViewerRsvp = (rsvp: ViewerRsvp | null) => {
    // Never start a partial list: the full one is what the buttons wait for.
    queryClient.setQueryData<ViewerRsvps>(viewerKey, old => {
      if (!old) return old
      const {[eventUri]: _, ...rest} = old
      return rsvp ? {...rest, [eventUri]: rsvp} : rest
    })
  }

  const updateCounts = (prev: RsvpStatus | null, next: RsvpStatus | null) => {
    queryClient.setQueryData<EventData>(
      eventKey,
      data => data && applyRsvpChange(data, prev, next),
    )
    queryClient.setQueriesData<DiscoverData>(
      {queryKey: [eventsDiscoverQueryKeyRoot]},
      data =>
        data && {
          ...data,
          pages: data.pages.map(page => ({
            ...page,
            records: page.records.map(record =>
              record.uri === eventUri
                ? applyRsvpChange(record, prev, next)
                : record,
            ),
          })),
        },
    )
  }

  return useMutation({
    mutationKey,
    scope: {id: runKey},
    mutationFn: async ({
      event,
      next,
    }: {
      event: Pick<EventRecord, 'uri' | 'cid'>
      /** The RSVP the viewer saw when pressing. */
      prev?: ViewerRsvp
      next: RsvpStatus | null
    }): Promise<ViewerRsvp | null> => {
      if (!did) throw new Error('Not signed in')
      const run = rsvpWriteRuns.get(runKey)!
      const repo = did as AtIdentifierString
      const plan = planRsvpWrite(run.rkeys, next)
      const record = next && {
        $type: RSVP_NSID,
        status: next,
        subject: {uri: event.uri, cid: event.cid},
        createdAt: new Date().toISOString(),
      }

      let rkey = plan.put
      if (record && plan.put) {
        await pdsClient.call(com.atproto.repo.putRecord, {
          repo,
          collection: RSVP_NSID,
          rkey: plan.put,
          record,
        })
      } else if (record && plan.create) {
        const res = await pdsClient.call(com.atproto.repo.createRecord, {
          repo,
          collection: RSVP_NSID,
          record,
        })
        rkey = res.uri.split('/').pop()
      }
      const kept = rkey ? [rkey] : []

      /*
       * Duplicates go best-effort: the RSVP has changed whether or not they
       * do, and any left are tried again on the next change.
       */
      const deleted = await Promise.allSettled(
        plan.delete.map(key =>
          pdsClient.call(com.atproto.repo.deleteRecord, {
            repo,
            collection: RSVP_NSID,
            rkey: key,
          }),
        ),
      )
      const remaining = plan.delete.filter(
        (_key, i) => deleted[i].status === 'rejected',
      )
      run.rkeys = [...kept, ...remaining]
      if (next && rkey) return {status: next, rkeys: run.rkeys}
      // Removing failed partway, so the RSVP is still there.
      if (!next && remaining.length) {
        throw new Error('Failed to delete RSVP records')
      }
      return null
    },
    onMutate: async ({prev, next}) => {
      // The first write of a run starts from what was loaded.
      if (!rsvpWriteRuns.has(runKey)) {
        rsvpWriteRuns.set(runKey, {rkeys: prev?.rkeys ?? [], failed: false})
      }
      await Promise.all([
        queryClient.cancelQueries({queryKey: viewerKey}),
        queryClient.cancelQueries({queryKey: eventKey}),
      ])
      const snapshot = {
        viewer: queryClient.getQueryData<ViewerRsvps>(viewerKey),
        event: queryClient.getQueryData<EventData>(eventKey),
        discover: queryClient.getQueriesData<DiscoverData>({
          queryKey: [eventsDiscoverQueryKeyRoot],
        }),
      }
      setViewerRsvp(next ? {status: next, rkeys: prev?.rkeys ?? []} : null)
      updateCounts(prev?.status ?? null, next)
      return {snapshot}
    },
    onSuccess: result => {
      // A later write's status is showing already; it sets its own.
      if (countPending() <= 1) setViewerRsvp(result)
      // The lists of who's going are refetched the next time they're opened.
      void queryClient.invalidateQueries({
        queryKey: [eventRsvpsQueryKeyRoot],
        refetchType: 'none',
      })
    },
    onError: (error, _vars, context) => {
      const run = rsvpWriteRuns.get(runKey)
      if (run) run.failed = true
      // Leave a later write's status showing; the run's end puts it right.
      if (context && countPending() <= 1) {
        queryClient.setQueryData(viewerKey, context.snapshot.viewer)
        queryClient.setQueryData(eventKey, context.snapshot.event)
        for (const [key, data] of context.snapshot.discover) {
          queryClient.setQueryData(key, data)
        }
      }
      if (!isNetworkError(error)) {
        logger.error('Failed to update event RSVP', {safeMessage: error})
      }
      Toast.show(l`Couldn’t update your RSVP`, {type: 'error'})
    },
    onSettled: () => {
      if (countPending() > 1) return
      const run = rsvpWriteRuns.get(runKey)
      rsvpWriteRuns.delete(runKey)
      if (run?.failed) {
        // Some writes may have gone through: read back what's there.
        void queryClient.invalidateQueries({queryKey: viewerKey})
      }
    },
  })
}

type ProfileView = app.bsky.actor.defs.ProfileViewDetailed

/** Most actors `app.bsky.actor.getProfiles` takes in one call. */
export const GET_PROFILES_MAX = 25

/**
 * The distinct valid DIDs in `dids`, in order. One malformed DID from the
 * index fails a whole getProfiles call.
 */
export function toProfileDids(dids: unknown[]): string[] {
  return [...new Set(dids.filter(did => isValidDid(did)))]
}

/**
 * AppView profiles for `dids`, in the same order, so they carry the viewer's
 * follow, mute and block state. Accounts getProfiles can't find, and invalid
 * DIDs, are left out.
 */
async function getProfilesInOrder(
  client: Client,
  rawDids: unknown[],
  signal?: AbortSignal,
): Promise<ProfileView[]> {
  const dids = toProfileDids(rawDids)
  const chunks: string[][] = []
  for (let i = 0; i < dids.length; i += GET_PROFILES_MAX) {
    chunks.push(dids.slice(i, i + GET_PROFILES_MAX))
  }
  const results = await Promise.all(
    chunks.map(actors =>
      client.call(
        app.bsky.actor.getProfiles,
        {actors: actors as AtIdentifierString[]},
        {signal},
      ),
    ),
  )
  const byDid = new Map<string, ProfileView>(
    results.flatMap(res => res.profiles).map(p => [p.did, p]),
  )
  return dids.flatMap(did => byDid.get(did) ?? [])
}

/**
 * Everyone who RSVP'd `status` to an event, page by page, as AppView
 * profiles. A person with several records can show up on more than one page,
 * so dedupe on `did` when flattening.
 */
export function useEventRsvpsQuery({
  uri,
  status,
  enabled = true,
}: {
  uri: string
  status: typeof RSVP_GOING | typeof RSVP_INTERESTED
  enabled?: boolean
}) {
  const client = useAppviewClient()

  return useInfiniteQuery({
    queryKey: createEventRsvpsQueryKey({uri, status}),
    enabled,
    queryFn: async ({pageParam, signal}) => {
      const page = await listRsvps(
        {
          subjectUri: uri,
          status,
          limit: EVENT_RSVPS_PAGE_SIZE,
          cursor: pageParam,
        },
        signal,
      )
      return {
        profiles: await getProfilesInOrder(
          client,
          page.records.map(record => record?.did),
          signal,
        ),
        cursor: page.cursor,
      }
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: getNextPage,
    staleTime: STALE.MINUTES.FIVE,
  })
}

const DISCOVER_SORT_PARAMS = {
  soonest: {sort: 'startsAt', order: 'asc'},
  popular: {sort: 'rsvpsGoingCount', order: 'desc'},
} as const

/**
 * Upcoming events from the events index, for the discover page, with their
 * hosts' AppView profiles so the list can be moderated. Never runs while the
 * discover flag is off.
 */
export function useEventsDiscoverQuery({
  sort,
  search,
}: {
  sort: EventsDiscoverSort
  search: string
}) {
  /*
   * Day granularity keeps the query key stable across renders. The index
   * compares startsAt as a string, so a bare date includes all of today.
   */
  const startsAtMin = new Date().toISOString().slice(0, 10)
  const term = search.trim()
  const client = useAppviewClient()

  return useInfiniteQuery({
    queryKey: createEventsDiscoverQueryKey({sort, search: term, startsAtMin}),
    enabled: isEventsDiscoverEnabled(),
    queryFn: async ({pageParam, signal}): Promise<EventsDiscoverPage> => {
      const page = await listEvents(
        {
          ...DISCOVER_SORT_PARAMS[sort],
          startsAtMin,
          search: term || undefined,
          rsvpsCountMin: term ? undefined : EVENTS_DISCOVER_MIN_RSVPS,
          limit: EVENTS_PAGE_SIZE,
          cursor: pageParam,
        },
        signal,
      )
      const hosts = await getProfilesInOrder(
        client,
        page.records.map(record => record?.did),
        signal,
      )
      return {...page, hosts}
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: getNextPage,
    staleTime: STALE.MINUTES.FIVE,
  })
}
