import {isRecordNotFoundError} from '#/lib/xrpc-error'
import {ResolvePdsError} from '#/state/session/resolve-pds'
import {isEventsNotFoundError} from './api'
import {type EventData, type EventRecord, type GetRecordResponse} from './types'

/** The event doesn't exist, or no longer does. */
export class EventNotFoundError extends Error {
  constructor() {
    super('Event not found')
    this.name = 'EventNotFoundError'
  }
}

/** The event record as the host's PDS returns it. */
export type StoredEvent = {cid?: string; value: unknown}

/**
 * Merges what the index and the host's PDS said about one event, fetched side
 * by side:
 *
 * - The PDS has the record: it wins, so edits and cancellations show at once,
 *   with counts and attendees from the index when it answered.
 * - The PDS says the record is gone: not found, even if the index still has
 *   it.
 * - The PDS couldn't be reached: the index's copy, if it has one.
 * - Neither has it: not found. Other failures are thrown, so they can be
 *   retried.
 */
export function combineEventSources(
  ref: {uri: string; did: string; rkey: string},
  indexed: PromiseSettledResult<GetRecordResponse<EventRecord>>,
  stored: PromiseSettledResult<StoredEvent>,
): EventData {
  if (stored.status === 'fulfilled') {
    const base: GetRecordResponse<EventRecord> =
      indexed.status === 'fulfilled'
        ? indexed.value
        : {...ref, cid: '', value: {}}
    return {
      ...base,
      ...ref,
      cid: stored.value.cid ?? base.cid,
      value: (stored.value.value ?? {}) as Record<string, unknown>,
      counted: indexed.status === 'fulfilled',
    }
  }

  if (isRecordNotFoundError(stored.reason)) throw new EventNotFoundError()
  if (indexed.status === 'fulfilled') {
    // The index's own idea of where the record lives isn't trusted.
    return {...indexed.value, ...ref, counted: true}
  }
  if (
    isEventsNotFoundError(indexed.reason) &&
    stored.reason instanceof ResolvePdsError &&
    stored.reason.reason !== 'timeout'
  ) {
    // The index doesn't know it and the host's account doesn't resolve.
    throw new EventNotFoundError()
  }
  throw isEventsNotFoundError(indexed.reason) ? stored.reason : indexed.reason
}
