import {EventsApiError} from '../api'
import {HostPdsError} from '../hostPds'
import {SafeFetchError} from '../safeFetch'
import {combineEventSources, EventNotFoundError} from '../source'
import {type EventRecord, type GetRecordResponse} from '../types'

const ref = {
  uri: 'at://did:plc:host/community.lexicon.calendar.event/1',
  did: 'did:plc:host',
  rkey: '1',
}

const indexed: GetRecordResponse<EventRecord> = {
  ...ref,
  cid: 'cid-indexed',
  value: {name: 'Old name'},
  rsvpsGoingCount: 4,
  profiles: [{did: 'did:plc:host', handle: 'host.test'}],
}

const ok = <T>(value: T): PromiseSettledResult<T> => ({
  status: 'fulfilled',
  value,
})
const failed = (reason: unknown): PromiseRejectedResult => ({
  status: 'rejected',
  reason,
})

const recordNotFound = new Error('Could not locate record: at://…')
const indexNotFound = new EventsApiError('Record not found', 404)
const indexDown = new EventsApiError('Bad gateway', 502)
const offline = new TypeError('Network request failed')

describe('combineEventSources', () => {
  it('shows the host’s record with the index’s counts', () => {
    const event = combineEventSources(
      ref,
      ok(indexed),
      ok({cid: 'cid-stored', value: {name: 'New name'}}),
    )
    expect(event).toMatchObject({
      ...ref,
      cid: 'cid-stored',
      value: {name: 'New name'},
      rsvpsGoingCount: 4,
      counted: true,
    })
    expect(event.profiles).toEqual(indexed.profiles)
  })

  it('shows the host’s record without counts when the index is down', () => {
    expect(
      combineEventSources(
        ref,
        failed(indexDown),
        ok({cid: 'cid-stored', value: {name: 'New name'}}),
      ),
    ).toEqual({
      ...ref,
      cid: 'cid-stored',
      value: {name: 'New name'},
      counted: false,
    })
  })

  it('shows an event the index has not seen yet', () => {
    expect(
      combineEventSources(
        ref,
        failed(indexNotFound),
        ok({cid: 'cid-stored', value: {name: 'New name'}}),
      ),
    ).toMatchObject({value: {name: 'New name'}, counted: false})
  })

  it('is not found once the host deleted it, whatever the index says', () => {
    expect(() =>
      combineEventSources(ref, ok(indexed), failed(recordNotFound)),
    ).toThrow(EventNotFoundError)
    expect(() =>
      combineEventSources(ref, failed(indexDown), failed(recordNotFound)),
    ).toThrow(EventNotFoundError)
  })

  it('falls back to the index when the host’s PDS cannot be reached', () => {
    expect(combineEventSources(ref, ok(indexed), failed(offline))).toEqual({
      ...indexed,
      counted: true,
    })
  })

  it('keeps the record’s own address when only the index answered', () => {
    const event = combineEventSources(
      ref,
      ok({...indexed, did: 'did:foo', rkey: '..'}),
      failed(offline),
    )
    expect(event).toMatchObject(ref)
  })

  it('is not found when the index has nothing and the host does not resolve', () => {
    expect(() =>
      combineEventSources(
        ref,
        failed(indexNotFound),
        failed(new HostPdsError('no such DID')),
      ),
    ).toThrow(EventNotFoundError)
  })

  it('reports the failure, to retry, when it cannot tell', () => {
    expect(() =>
      combineEventSources(ref, failed(indexNotFound), failed(offline)),
    ).toThrow(offline)
    expect(() =>
      combineEventSources(
        ref,
        failed(indexNotFound),
        failed(new SafeFetchError('timed out', 'timeout')),
      ),
    ).toThrow(SafeFetchError)
    expect(() =>
      combineEventSources(ref, failed(indexDown), failed(offline)),
    ).toThrow(indexDown)
  })
})
