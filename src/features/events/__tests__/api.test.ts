import {
  EventsApiError,
  getEvent,
  isEventsNotFoundError,
  listEvents,
  listRsvps,
  normalizeEvent,
} from '../api'
import {EVENTS_INDEX_NAMESPACE, EVENTS_INDEX_URL} from '../config'
import {RSVP_GOING, RSVP_INTERESTED} from '../rsvp'
import {type EventRecord} from '../types'

const EVENT = 'at://did:plc:host/community.lexicon.calendar.event/1'
const fetchMock = jest.spyOn(global, 'fetch')

// The index is fetched through expo/fetch; route it to the spied global.
jest.mock('expo/fetch', () => ({
  fetch: (...args: Parameters<typeof fetch>) => global.fetch(...args),
}))

function respond(body: unknown, init: {status?: number} = {}) {
  fetchMock.mockResolvedValueOnce(
    new Response(body === undefined ? 'not JSON' : JSON.stringify(body), {
      status: init.status ?? 200,
      statusText: 'Status text',
    }),
  )
}

function requestedUrl() {
  return new URL(fetchMock.mock.calls[0][0] as string)
}

beforeEach(() => {
  fetchMock.mockReset()
})

describe('events index client', () => {
  it('calls the configured index under its namespace', async () => {
    respond({uri: EVENT, value: {}})
    await getEvent({uri: EVENT, profiles: true, hydrateRsvps: 5})

    const url = requestedUrl()
    expect(url.origin).toBe(new URL(EVENTS_INDEX_URL).origin)
    expect(url.pathname).toBe(`/xrpc/${EVENTS_INDEX_NAMESPACE}.event.getRecord`)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      uri: EVENT,
      profiles: 'true',
      hydrateRsvps: '5',
    })
  })

  it('leaves out parameters that are not set', async () => {
    respond({records: []})
    await listEvents({
      startsAtMin: '2026-11-30',
      search: undefined,
      cursor: undefined,
      limit: 30,
    })

    const url = requestedUrl()
    expect(url.pathname).toBe(
      `/xrpc/${EVENTS_INDEX_NAMESPACE}.event.listRecords`,
    )
    expect(Object.fromEntries(url.searchParams)).toEqual({
      startsAtMin: '2026-11-30',
      limit: '30',
    })
  })

  it('asks for the RSVPs to one event by full status token', async () => {
    respond({records: []})
    await listRsvps({subjectUri: EVENT, status: RSVP_GOING, limit: 25})

    const url = requestedUrl()
    expect(url.pathname).toBe(
      `/xrpc/${EVENTS_INDEX_NAMESPACE}.rsvp.listRecords`,
    )
    expect(url.searchParams.get('subjectUri')).toBe(EVENT)
    expect(url.searchParams.get('status')).toBe(RSVP_GOING)
  })

  it('passes the abort signal on', async () => {
    respond({records: []})
    const {signal} = new AbortController()
    await listEvents({}, signal)
    const init = fetchMock.mock.calls[0][1]!
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.signal?.aborted).toBe(false)
  })

  it('aborts the request when the caller does', async () => {
    let seen: AbortSignal | undefined
    fetchMock.mockImplementationOnce((_url, init) => {
      seen = init?.signal ?? undefined
      return new Promise((_resolve, reject) =>
        seen?.addEventListener('abort', () => reject(new Error('aborted'))),
      )
    })
    const controller = new AbortController()
    const request = listEvents({}, controller.signal)
    controller.abort()
    await expect(request).rejects.toThrow('aborted')
    expect(seen?.aborted).toBe(true)
  })

  it('does not follow redirects or send cookies', async () => {
    respond({records: []})
    await listEvents({})
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      redirect: 'error',
      credentials: 'omit',
    })
  })

  it('refuses a response over the size cap', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({records: [], pad: 'x'.repeat(2 << 20)})),
    )
    await expect(listEvents({})).rejects.toMatchObject({reason: 'too_large'})
  })

  it('throws the index’s error with its status', async () => {
    respond({error: 'Record not found'}, {status: 404})
    const error = await getEvent({uri: EVENT}).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EventsApiError)
    expect(error).toMatchObject({message: 'Record not found', status: 404})
    expect(isEventsNotFoundError(error)).toBe(true)
  })

  it('falls back to the status text for a non-JSON error', async () => {
    respond(undefined, {status: 502})
    const error = await getEvent({uri: EVENT}).catch((e: unknown) => e)
    expect(error).toMatchObject({message: 'Status text', status: 502})
    expect(isEventsNotFoundError(error)).toBe(false)
  })
})

describe('normalizeEvent', () => {
  it('keys hydrated RSVPs by full status token', () => {
    // atmo.rsvp keys them by the bare word and adds an `other` bucket.
    const event = normalizeEvent({
      uri: EVENT,
      rsvps: {
        going: [{did: 'a'}],
        interested: [{did: 'b'}],
        other: [{did: 'c'}],
      },
    } as unknown as EventRecord)
    expect(event.rsvps).toEqual({
      [RSVP_GOING]: [{did: 'a'}],
      [RSVP_INTERESTED]: [{did: 'b'}],
    })
  })

  it('keeps RSVPs that already are', () => {
    const event = normalizeEvent({
      uri: EVENT,
      rsvps: {[RSVP_GOING]: [{did: 'a'}], going: [{did: 'b'}]},
    } as unknown as EventRecord)
    expect(event.rsvps).toEqual({[RSVP_GOING]: [{did: 'a'}, {did: 'b'}]})
  })

  it('normalises every event of a list', async () => {
    respond({records: [{uri: EVENT, rsvps: {going: [{did: 'a'}]}}]})
    const page = await listEvents({})
    expect(page.records[0].rsvps).toEqual({[RSVP_GOING]: [{did: 'a'}]})
  })

  it('leaves an event without hydrated RSVPs alone', () => {
    const event = {uri: EVENT} as EventRecord
    expect(normalizeEvent(event)).toBe(event)
  })
})
