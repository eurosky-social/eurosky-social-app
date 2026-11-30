import {type PropsWithChildren} from 'react'
import {jsonToLex} from '@atproto/lex'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {
  notifyManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {type Features} from '#/analytics/features'
import {app, com} from '#/lexicons'
import {EVENTS_INDEX_NAMESPACE} from '../config'
import {
  createEventQueryKey,
  createViewerEventRsvpsQueryKey,
  EVENT_SOURCE_GRACE_MS,
  toProfileDids,
  useEventByRefQuery,
  useEventQuery,
  useEventRsvpMutation,
  useEventsDiscoverQuery,
  useViewerEventRsvpsQuery,
} from '../queries'
import {parseEvent} from '../record'
import {RSVP_GOING, RSVP_INTERESTED} from '../rsvp'
import {type EventData, type ViewerRsvp, type ViewerRsvps} from '../types'

const VIEWER = 'did:plc:viewer'
const HOST = 'did:plc:host'
const EVENT = `at://${HOST}/community.lexicon.calendar.event/1`

const mockAppviewCall = jest.fn()
const mockPdsCall = jest.fn()
const mockHostPdsCall = jest.fn()
const mockResolveDidAndPds = jest.fn()
const mockToast = jest.fn()
let mockDiscoverFlag: boolean | undefined

// The app-wide mock of `multiformats/cid` can't tell a CID from anything else.
jest.unmock('multiformats/cid')

/** Uses the checked-in policy unless a test overrides the discover flag. */
jest.mock('#/analytics/features', () => {
  const actual = jest.requireActual<typeof import('#/analytics/features')>(
    '#/analytics/features',
  )
  return {
    ...actual,
    features: {
      ...actual.features,
      enabled: (feature: Features) =>
        feature === actual.Features.EventsDiscoverEnable &&
        mockDiscoverFlag !== undefined
          ? mockDiscoverFlag
          : actual.features.enabled(feature),
    },
  }
})

jest.mock('#/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  },
}))
jest.mock('#/components/Toast', () => ({
  show: (...args: unknown[]) => mockToast(...args),
}))
jest.mock('#/state/session', () => ({
  useAppviewClient: () => ({call: mockAppviewCall}),
  usePdsClient: () => ({call: mockPdsCall}),
  useSession: () => ({
    hasSession: true,
    currentAccount: {did: 'did:plc:viewer'},
  }),
}))
const mockResolvedDids: Record<string, string> = {}
jest.mock('#/state/queries/resolve-uri', () => ({
  useResolveDidQuery: (actor?: string) => ({
    data: actor && (mockResolvedDids[actor] ?? actor),
    error: null,
  }),
}))
jest.mock('../hostPds', () => ({
  HostPdsError: class HostPdsError extends Error {},
  resolveHostPds: (did: string) => mockResolveDidAndPds(did),
  getEventRecordFromPds: (
    pds: string,
    did: string,
    rkey: string,
    signal?: AbortSignal,
  ) =>
    mockHostPdsCall(
      pds,
      'getRecord',
      {repo: did, collection: 'community.lexicon.calendar.event', rkey},
      {signal},
    ),
}))
// The index is fetched through expo/fetch; route it to the spied global.
jest.mock('expo/fetch', () => ({
  fetch: (...args: Parameters<typeof fetch>) => global.fetch(...args),
}))

const fetchMock = jest.spyOn(global, 'fetch')

function respondFromIndex(body: unknown, status = 200) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: {'content-type': 'application/json'},
      }),
    ),
  )
}

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: {queries: {gcTime: Infinity, retryDelay: 0}},
  })
  const wrapper = ({children}: PropsWithChildren) => (
    <I18nProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </I18nProvider>
  )
  return {queryClient, wrapper}
}

i18n.loadAndActivate({locale: 'en', messages: {}})

// Retries settle on timers; let React see those updates as part of the test.
notifyManager.setNotifyFunction(fn => {
  act(fn)
})

beforeEach(() => {
  jest.clearAllMocks()
  fetchMock.mockReset()
  mockDiscoverFlag = undefined
  mockResolveDidAndPds.mockResolvedValue('https://pds.example')
})

describe('useEventsDiscoverQuery', () => {
  it('makes no request with EventsDiscoverEnable off (checked-in policy)', async () => {
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventsDiscoverQuery({sort: 'soonest', search: ''}),
      {wrapper},
    )

    await waitFor(() => expect(result.current.fetchStatus).toBe('idle'))
    expect(result.current.isPending).toBe(true)
    expect(result.current.data).toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockAppviewCall).not.toHaveBeenCalled()
    expect(mockPdsCall).not.toHaveBeenCalled()
  })

  it('makes no request with the flag off even when asked to refetch', async () => {
    const {wrapper, queryClient} = setup()
    renderHook(() => useEventsDiscoverQuery({sort: 'popular', search: 'x'}), {
      wrapper,
    })

    await act(() => queryClient.refetchQueries())
    await act(() => queryClient.invalidateQueries())
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockAppviewCall).not.toHaveBeenCalled()
  })

  it('lists upcoming events with their hosts when the flag is on', async () => {
    mockDiscoverFlag = true
    respondFromIndex({
      records: [{uri: EVENT, cid: 'cid', did: HOST, rkey: '1', value: {}}],
      cursor: 'next',
    })
    mockAppviewCall.mockResolvedValue({
      profiles: [{did: HOST, handle: 'host.test'}],
    })
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventsDiscoverQuery({sort: 'popular', search: ' berlin '}),
      {wrapper},
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(url.pathname).toBe(
      `/xrpc/${EVENTS_INDEX_NAMESPACE}.event.listRecords`,
    )
    // A search covers every event; the default list doesn't, see below.
    expect(Object.fromEntries(url.searchParams)).toEqual({
      sort: 'rsvpsGoingCount',
      order: 'desc',
      search: 'berlin',
      startsAtMin: new Date().toISOString().slice(0, 10),
      limit: '30',
    })
    expect(mockAppviewCall).toHaveBeenCalledWith(
      app.bsky.actor.getProfiles,
      {actors: [HOST]},
      expect.anything(),
    )
    expect(result.current.data?.pages[0].hosts).toEqual([
      {did: HOST, handle: 'host.test'},
    ])
    expect(result.current.hasNextPage).toBe(true)
  })
})

describe('getProfiles requests', () => {
  it('ask only for valid DIDs, at most 25 at a time', async () => {
    mockDiscoverFlag = true
    const valid = Array.from({length: 30}, (_, i) => `did:plc:host${i}`)
    respondFromIndex({
      records: [
        ...valid.map((did, i) => ({
          uri: `at://${did}/community.lexicon.calendar.event/${i}`,
          cid: 'cid',
          did,
          rkey: String(i),
          value: {},
        })),
        {uri: 'x', cid: 'cid', did: 'not a did', rkey: '1', value: {}},
        {uri: 'y', cid: 'cid', did: valid[0], rkey: '2', value: {}},
        null,
      ],
    })
    mockAppviewCall.mockResolvedValue({profiles: []})
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventsDiscoverQuery({sort: 'soonest', search: ''}),
      {wrapper},
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const asked = (
      mockAppviewCall.mock.calls as [unknown, {actors: string[]}][]
    ).map(call => call[1].actors)
    expect(asked.map(actors => actors.length)).toEqual([25, 5])
    expect(asked.flat()).toEqual(valid)
  })

  it('toProfileDids keeps valid DIDs once, in order', () => {
    expect(
      toProfileDids(['did:plc:b', 'nope', null, 'did:plc:a', 'did:plc:b', 3]),
    ).toEqual(['did:plc:b', 'did:plc:a'])
  })
})

describe('useEventsDiscoverQuery without a search', () => {
  it('lists only events somebody RSVP’d to, soonest first', async () => {
    mockDiscoverFlag = true
    respondFromIndex({records: []})
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventsDiscoverQuery({sort: 'soonest', search: ''}),
      {wrapper},
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const url = new URL(fetchMock.mock.calls[0][0] as string)
    expect(Object.fromEntries(url.searchParams)).toEqual({
      sort: 'startsAt',
      order: 'asc',
      rsvpsCountMin: '1',
      startsAtMin: new Date().toISOString().slice(0, 10),
      limit: '30',
    })
    // Nobody to look up, so the AppView isn't asked.
    expect(mockAppviewCall).not.toHaveBeenCalled()
    expect(result.current.hasNextPage).toBe(false)
  })
})

describe('useEventQuery', () => {
  it('reads the record from the host’s PDS and the counts from the index', async () => {
    respondFromIndex({
      uri: EVENT,
      cid: 'cid-indexed',
      did: HOST,
      rkey: '1',
      value: {name: 'Old name'},
      rsvpsGoingCount: 2,
      rsvps: {going: [{did: 'did:plc:guest'}]},
    })
    mockHostPdsCall.mockResolvedValue({
      uri: EVENT,
      cid: 'cid-stored',
      value: {name: 'New name'},
    })
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockResolveDidAndPds).toHaveBeenCalledWith(HOST)
    // The index is asked without following redirects.
    expect(fetchMock.mock.calls[0][1]).toMatchObject({redirect: 'error'})
    expect(mockHostPdsCall).toHaveBeenCalledWith(
      'https://pds.example',
      'getRecord',
      {repo: HOST, collection: 'community.lexicon.calendar.event', rkey: '1'},
      expect.anything(),
    )
    expect(result.current.data).toMatchObject({
      cid: 'cid-stored',
      value: {name: 'New name'},
      rsvpsGoingCount: 2,
      rsvps: {[RSVP_GOING]: [{did: 'did:plc:guest'}]},
      counted: true,
    })
  })

  it('stores the record as plain JSON, blob refs included', async () => {
    respondFromIndex({error: 'Record not found'}, 404)
    const image = {
      $type: 'blob',
      ref: {
        $link: 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7ru',
      },
      mimeType: 'image/png',
      size: 27119,
    }
    mockHostPdsCall.mockResolvedValue({
      uri: EVENT,
      cid: 'cid-stored',
      // As the lex client hands it over, with the ref decoded to a CID.
      value: jsonToLex({name: 'Meetup', media: [{content: image}]}),
    })
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.value).toEqual({
      name: 'Meetup',
      media: [{content: image}],
    })
    expect(parseEvent(result.current.data?.value)?.image?.cid).toBe(
      image.ref.$link,
    )
  })

  it('still shows the event when the index is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'))
    mockHostPdsCall.mockResolvedValue({
      uri: EVENT,
      cid: 'cid-stored',
      value: {name: 'Meetup'},
    })
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toMatchObject({
      value: {name: 'Meetup'},
      counted: false,
    })
  })

  it('shows what the host’s PDS has when the index hangs, then adds the counts', async () => {
    let answerIndex: (res: Response) => void = () => {}
    fetchMock.mockImplementation(
      () => new Promise<Response>(resolve => (answerIndex = resolve)),
    )
    mockHostPdsCall.mockResolvedValue({
      uri: EVENT,
      cid: 'cid-stored',
      value: {name: 'Meetup'},
    })
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true), {
      timeout: EVENT_SOURCE_GRACE_MS + 1000,
    })
    expect(result.current.data).toMatchObject({
      value: {name: 'Meetup'},
      counted: false,
    })

    act(() => {
      answerIndex(
        new Response(
          JSON.stringify({
            uri: EVENT,
            cid: 'cid',
            did: HOST,
            rkey: '1',
            value: {},
            rsvpsGoingCount: 7,
          }),
        ),
      )
    })
    await waitFor(() =>
      expect(result.current.data).toMatchObject({
        value: {name: 'Meetup'},
        rsvpsGoingCount: 7,
        counted: true,
      }),
    )
  })

  it('shows the index’s copy when the host’s PDS hangs', async () => {
    respondFromIndex({
      uri: EVENT,
      cid: 'cid',
      did: HOST,
      rkey: '1',
      value: {name: 'Indexed'},
    })
    mockHostPdsCall.mockImplementation(() => new Promise(() => {}))
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true), {
      timeout: EVENT_SOURCE_GRACE_MS + 1000,
    })
    expect(result.current.data).toMatchObject({
      value: {name: 'Indexed'},
      counted: true,
    })
  })

  it('is not found, without retrying, once the host deleted the record', async () => {
    respondFromIndex({uri: EVENT, cid: 'cid', did: HOST, rkey: '1', value: {}})
    mockHostPdsCall.mockRejectedValue(
      new Error('Could not locate record: at://…'),
    )
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: EVENT}), {wrapper})

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.name).toBe('EventNotFoundError')
    expect(mockHostPdsCall).toHaveBeenCalledTimes(1)
  })

  it('waits for a URI', () => {
    const {wrapper} = setup()
    const {result} = renderHook(() => useEventQuery({uri: undefined}), {
      wrapper,
    })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('useEventByRefQuery', () => {
  it('returns the host’s DID beside the URI', async () => {
    respondFromIndex({uri: EVENT, cid: 'cid', did: HOST, rkey: '1', value: {}})
    mockHostPdsCall.mockResolvedValue({uri: EVENT, cid: 'c', value: {}})
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventByRefQuery({actor: HOST, rkey: '1'}),
      {wrapper},
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.did).toBe(HOST)
    expect(result.current.uri).toBe(EVENT)
  })

  it('does not trust a malformed DID from handle resolution', () => {
    mockResolvedDids['alice.test'] = 'did:web:127.0.0.1%3A8080'
    const {wrapper} = setup()
    const {result} = renderHook(
      () => useEventByRefQuery({actor: 'alice.test', rkey: '1'}),
      {wrapper},
    )
    expect(result.current.uri).toBeUndefined()
    expect(result.current.did).toBeUndefined()
    expect(result.current.resolveError?.name).toBe('EventNotFoundError')
    expect(fetchMock).not.toHaveBeenCalled()
    delete mockResolvedDids['alice.test']
  })
})

describe('useEventQuery with a malformed URI', () => {
  it('is not found without making a request', async () => {
    const {wrapper} = setup()
    const {result} = renderHook(
      () =>
        useEventQuery({uri: 'at://did:foo/community.lexicon.calendar.event/1'}),
      {wrapper},
    )
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.name).toBe('EventNotFoundError')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(mockHostPdsCall).not.toHaveBeenCalled()
  })
})

describe('useViewerEventRsvpsQuery', () => {
  it('reads the viewer’s RSVPs from their own repo, page by page', async () => {
    const rsvp = (rkey: string, status: string) => ({
      uri: `at://${VIEWER}/community.lexicon.calendar.rsvp/${rkey}`,
      value: {status, subject: {uri: EVENT}},
    })
    mockPdsCall
      .mockResolvedValueOnce({records: [rsvp('b', RSVP_GOING)], cursor: 'c1'})
      .mockResolvedValueOnce({records: [rsvp('a', RSVP_INTERESTED)]})
    const {wrapper} = setup()
    const {result} = renderHook(() => useViewerEventRsvpsQuery(), {wrapper})

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(mockPdsCall).toHaveBeenNthCalledWith(
      2,
      com.atproto.repo.listRecords,
      {
        repo: VIEWER,
        collection: 'community.lexicon.calendar.rsvp',
        limit: 100,
        cursor: 'c1',
      },
      expect.anything(),
    )
    expect(result.current.data).toEqual({
      [EVENT]: {status: RSVP_GOING, rkeys: ['b', 'a']},
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('useEventRsvpMutation', () => {
  const event = {uri: EVENT, cid: 'cid-event'}
  const eventKey = createEventQueryKey({uri: EVENT})
  const viewerKey = createViewerEventRsvpsQueryKey({did: VIEWER})

  function setupWithEvent(viewer: ViewerRsvps = {}) {
    const ctx = setup()
    ctx.queryClient.setQueryData<EventData>(eventKey, {
      uri: EVENT,
      cid: 'cid-event',
      did: HOST,
      rkey: '1',
      value: {name: 'Meetup'},
      rsvpsCount: 3,
      rsvpsGoingCount: 2,
      rsvpsInterestedCount: 1,
      counted: true,
    })
    ctx.queryClient.setQueryData<ViewerRsvps>(viewerKey, viewer)
    const hook = renderHook(() => useEventRsvpMutation(EVENT), {
      wrapper: ctx.wrapper,
    })
    return {...ctx, ...hook}
  }

  type PdsCall = [method: unknown, params: {rkey?: string}]

  function callsTo(method: unknown) {
    return (mockPdsCall.mock.calls as PdsCall[]).filter(
      call => call[0] === method,
    )
  }

  it('creates an RSVP record pointing at the event and counts it', async () => {
    mockPdsCall.mockResolvedValue({
      uri: `at://${VIEWER}/community.lexicon.calendar.rsvp/new`,
    })
    const {result, queryClient} = setupWithEvent()

    await act(() => result.current.mutateAsync({event, next: RSVP_GOING}))

    expect(mockPdsCall).toHaveBeenCalledTimes(1)
    expect(mockPdsCall).toHaveBeenCalledWith(com.atproto.repo.createRecord, {
      repo: VIEWER,
      collection: 'community.lexicon.calendar.rsvp',
      record: {
        $type: 'community.lexicon.calendar.rsvp',
        status: RSVP_GOING,
        subject: {uri: EVENT, cid: 'cid-event'},
        createdAt: expect.any(String),
      },
    })
    expect(queryClient.getQueryData(viewerKey)).toEqual({
      [EVENT]: {status: RSVP_GOING, rkeys: ['new']},
    })
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsCount: 4,
      rsvpsGoingCount: 3,
      rsvpsInterestedCount: 1,
    })
    // The index lags the write, so nothing is refetched from it.
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('updates the newest record and deletes duplicates left by other apps', async () => {
    mockPdsCall.mockResolvedValue({})
    const prev = {status: RSVP_GOING, rkeys: ['c', 'b', 'a']} as const
    const {result, queryClient} = setupWithEvent({
      [EVENT]: {...prev, rkeys: [...prev.rkeys]},
    })

    await act(() =>
      result.current.mutateAsync({
        event,
        prev: {...prev, rkeys: [...prev.rkeys]},
        next: RSVP_INTERESTED,
      }),
    )

    expect(callsTo(com.atproto.repo.putRecord)).toHaveLength(1)
    expect(callsTo(com.atproto.repo.putRecord)[0][1]).toMatchObject({
      rkey: 'c',
      record: {status: RSVP_INTERESTED},
    })
    expect(
      callsTo(com.atproto.repo.deleteRecord).map(call => call[1].rkey),
    ).toEqual(['b', 'a'])
    expect(callsTo(com.atproto.repo.createRecord)).toHaveLength(0)
    expect(queryClient.getQueryData(viewerKey)).toEqual({
      [EVENT]: {status: RSVP_INTERESTED, rkeys: ['c']},
    })
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsCount: 3,
      rsvpsGoingCount: 1,
      rsvpsInterestedCount: 2,
    })
  })

  it('deletes every record when the RSVP is removed', async () => {
    mockPdsCall.mockResolvedValue({})
    const prev: ViewerRsvp = {status: RSVP_GOING, rkeys: ['b', 'a']}
    const {result, queryClient} = setupWithEvent({[EVENT]: prev})

    await act(() => result.current.mutateAsync({event, prev, next: null}))

    expect(
      callsTo(com.atproto.repo.deleteRecord).map(call => call[1].rkey),
    ).toEqual(['b', 'a'])
    expect(mockPdsCall).toHaveBeenCalledTimes(2)
    expect(queryClient.getQueryData(viewerKey)).toEqual({})
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsCount: 2,
      rsvpsGoingCount: 1,
    })
  })

  it('puts everything back and says so when the write fails', async () => {
    mockPdsCall.mockRejectedValue(new Error('Internal Server Error'))
    const prev: ViewerRsvp = {status: RSVP_INTERESTED, rkeys: ['a']}
    const {result, queryClient} = setupWithEvent({[EVENT]: prev})

    await act(() =>
      result.current
        .mutateAsync({event, prev, next: RSVP_GOING})
        .catch(() => {}),
    )

    expect(queryClient.getQueryData(viewerKey)).toEqual({[EVENT]: prev})
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsCount: 3,
      rsvpsGoingCount: 2,
      rsvpsInterestedCount: 1,
    })
    expect(mockToast).toHaveBeenCalledWith(
      expect.stringContaining('RSVP'),
      expect.objectContaining({type: 'error'}),
    )
  })

  it('keeps the new status when deleting a duplicate fails', async () => {
    mockPdsCall.mockImplementation((method: unknown) =>
      method === com.atproto.repo.deleteRecord
        ? Promise.reject(new Error('Internal Server Error'))
        : Promise.resolve({}),
    )
    const prev: ViewerRsvp = {status: RSVP_GOING, rkeys: ['b', 'a']}
    const {result, queryClient} = setupWithEvent({[EVENT]: prev})

    await act(() =>
      result.current.mutateAsync({event, prev, next: RSVP_INTERESTED}),
    )

    // Kept, with the duplicate left to clean up next time.
    expect(queryClient.getQueryData(viewerKey)).toEqual({
      [EVENT]: {status: RSVP_INTERESTED, rkeys: ['b', 'a']},
    })
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsGoingCount: 1,
      rsvpsInterestedCount: 2,
    })
    expect(mockToast).not.toHaveBeenCalled()
  })

  it('reads the viewer’s RSVPs back after a failed write', async () => {
    mockPdsCall.mockRejectedValue(new Error('Internal Server Error'))
    const {result, queryClient} = setupWithEvent()
    const invalidate = jest.spyOn(queryClient, 'invalidateQueries')

    await act(() =>
      result.current.mutateAsync({event, next: RSVP_GOING}).catch(() => {}),
    )

    expect(invalidate).toHaveBeenCalledWith({queryKey: viewerKey})
  })

  it('writes one at a time across components, from the last write', async () => {
    let finishCreate: (value: unknown) => void = () => {}
    mockPdsCall.mockImplementation((method: unknown) =>
      method === com.atproto.repo.createRecord
        ? new Promise(resolve => (finishCreate = resolve))
        : Promise.resolve({}),
    )
    const {result, queryClient, wrapper} = setupWithEvent()
    // The same event shown a second time, e.g. in a post and on its page.
    const other = renderHook(() => useEventRsvpMutation(EVENT), {wrapper})

    act(() => {
      result.current.mutate({event, next: RSVP_GOING})
    })
    await waitFor(() => expect(mockPdsCall).toHaveBeenCalledTimes(1))
    // Pressed again before the first write is done, seeing no record yet.
    act(() => {
      other.result.current.mutate({
        event,
        prev: {status: RSVP_GOING, rkeys: []},
        next: RSVP_INTERESTED,
      })
    })
    await act(() => new Promise(resolve => setTimeout(resolve, 10)))
    expect(mockPdsCall).toHaveBeenCalledTimes(1)

    act(() => {
      finishCreate({uri: `at://${VIEWER}/community.lexicon.calendar.rsvp/new`})
    })
    await waitFor(() =>
      expect(queryClient.getQueryData(viewerKey)).toEqual({
        [EVENT]: {status: RSVP_INTERESTED, rkeys: ['new']},
      }),
    )
    expect(callsTo(com.atproto.repo.createRecord)).toHaveLength(1)
    expect(callsTo(com.atproto.repo.putRecord)).toHaveLength(1)
    expect(callsTo(com.atproto.repo.putRecord)[0][1]).toMatchObject({
      rkey: 'new',
      record: {status: RSVP_INTERESTED},
    })
    expect(queryClient.getQueryData(eventKey)).toMatchObject({
      rsvpsCount: 4,
      rsvpsGoingCount: 2,
      rsvpsInterestedCount: 2,
    })
  })
})
