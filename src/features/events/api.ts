import {EVENTS_INDEX_NAMESPACE, EVENTS_INDEX_URL} from './config'
import {toRsvpStatus} from './rsvp'
import {createSafeFetch} from './safeFetch'
import {
  type EventListParams,
  type EventRecord,
  type GetRecordResponse,
  type ListResponse,
  type RsvpRecord,
  type RsvpStatus,
} from './types'

type Params = Record<string, string | number | boolean | undefined>

/** Lists of events are bigger than one record. */
const INDEX_MAX_BYTES = 1024 * 1024

const indexFetch = createSafeFetch({maxBytes: INDEX_MAX_BYTES})

/** Error returned by the events index, carrying its HTTP status. */
export class EventsApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
    this.name = 'EventsApiError'
  }
}

export function isEventsNotFoundError(e: unknown) {
  return e instanceof EventsApiError && e.status === 404
}

async function xrpcGet<T>(
  method: string,
  params: Params,
  signal?: AbortSignal,
): Promise<T> {
  const url = new URL(
    `/xrpc/${EVENTS_INDEX_NAMESPACE}.${method}`,
    EVENTS_INDEX_URL,
  )
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value))
  }

  const res = await indexFetch(url.href, {signal})
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string
    } | null
    throw new EventsApiError(body?.error ?? res.statusText, res.status)
  }
  return (await res.json()) as T
}

/**
 * Hydrated RSVPs are keyed by full status token on some instances and by the
 * bare word (`going`) on others, with extra keys like `other`. Keeps the known
 * statuses under their full token.
 */
export function normalizeEvent<T extends EventRecord>(event: T): T {
  if (!event.rsvps) return event
  const rsvps: EventRecord['rsvps'] = {}
  for (const [key, list] of Object.entries(event.rsvps)) {
    const status = toRsvpStatus(key)
    if (status && Array.isArray(list)) {
      rsvps[status] = [...(rsvps[status] ?? []), ...list]
    }
  }
  return {...event, rsvps}
}

export async function listEvents(
  params: EventListParams,
  signal?: AbortSignal,
): Promise<ListResponse<EventRecord>> {
  const res = await xrpcGet<ListResponse<EventRecord>>(
    'event.listRecords',
    params,
    signal,
  )
  const records: unknown[] = Array.isArray(res.records) ? res.records : []
  return {
    ...res,
    records: records
      .filter(
        (record): record is EventRecord =>
          !!record && typeof record === 'object',
      )
      .map(normalizeEvent),
  }
}

export async function getEvent(
  params: {uri: string; profiles?: boolean; hydrateRsvps?: number},
  signal?: AbortSignal,
): Promise<GetRecordResponse<EventRecord>> {
  return normalizeEvent(
    await xrpcGet<GetRecordResponse<EventRecord>>(
      'event.getRecord',
      params,
      signal,
    ),
  )
}

/**
 * RSVP records to one event, optionally of one status. One person can hold
 * several records for the same event, so dedupe on `did`.
 */
export function listRsvps(
  params: {
    subjectUri: string
    status?: RsvpStatus
    limit?: number
    cursor?: string
  },
  signal?: AbortSignal,
) {
  return xrpcGet<ListResponse<RsvpRecord>>('rsvp.listRecords', params, signal)
}
