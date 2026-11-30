import {
  applyRsvpChange,
  collectViewerRsvps,
  getHydratedAttendees,
  getNextRsvpStatus,
  planRsvpWrite,
  resolveViewerRsvps,
  RSVP_GOING,
  RSVP_INTERESTED,
  RSVP_NOTGOING,
  toRsvpStatus,
} from '../rsvp'
import {type EventRecord} from '../types'

const EVENT = 'at://did:plc:host/community.lexicon.calendar.event/1'
const OTHER = 'at://did:plc:host/community.lexicon.calendar.event/2'

function rsvp(
  rkey: string,
  eventUri: unknown,
  status: unknown,
  createdAt?: string,
) {
  return {
    uri: `at://did:plc:me/community.lexicon.calendar.rsvp/${rkey}`,
    value: {status, subject: {uri: eventUri}, createdAt},
  }
}

describe('toRsvpStatus', () => {
  it('reads full tokens and the bare words some indexes use', () => {
    expect(toRsvpStatus(RSVP_GOING)).toBe(RSVP_GOING)
    expect(toRsvpStatus('going')).toBe(RSVP_GOING)
    expect(toRsvpStatus('interested')).toBe(RSVP_INTERESTED)
    expect(toRsvpStatus('notgoing')).toBe(RSVP_NOTGOING)
  })

  it.each(['other', '', 'community.lexicon.calendar.rsvp#maybe', 3, null])(
    'does not know %p',
    value => {
      expect(toRsvpStatus(value)).toBeUndefined()
    },
  )
})

describe('getNextRsvpStatus', () => {
  it('sets the pressed status', () => {
    expect(getNextRsvpStatus(undefined, RSVP_GOING)).toBe(RSVP_GOING)
    expect(getNextRsvpStatus(RSVP_INTERESTED, RSVP_GOING)).toBe(RSVP_GOING)
  })

  it('removes the RSVP when its own button is pressed again', () => {
    expect(getNextRsvpStatus(RSVP_GOING, RSVP_GOING)).toBeNull()
  })
})

describe('collectViewerRsvps', () => {
  const read = (...pages: {uri: string; value: unknown}[][]) => {
    const collected = {}
    for (const records of pages) collectViewerRsvps(records, collected)
    return resolveViewerRsvps(collected)
  }

  it('keeps the newest status per event and every record key', () => {
    expect(
      read([
        rsvp('c', EVENT, RSVP_INTERESTED, '2026-11-03T00:00:00Z'),
        rsvp('b', OTHER, RSVP_GOING, '2026-11-02T00:00:00Z'),
        rsvp('a', EVENT, RSVP_GOING, '2026-11-01T00:00:00Z'),
      ]),
    ).toEqual({
      [EVENT]: {status: RSVP_INTERESTED, rkeys: ['c', 'a']},
      [OTHER]: {status: RSVP_GOING, rkeys: ['b']},
    })
  })

  it('picks the newest by createdAt, not by record key', () => {
    // listRecords sorts by key; a hash key from another app sorts first.
    expect(
      read([
        rsvp('b5b39af03726a', EVENT, RSVP_GOING, '2026-01-01T00:00:00Z'),
        rsvp('3mabcdefghijk', EVENT, RSVP_INTERESTED, '2026-06-01T00:00:00Z'),
      ])[EVENT],
    ).toEqual({
      status: RSVP_INTERESTED,
      rkeys: ['3mabcdefghijk', 'b5b39af03726a'],
    })
  })

  it('prefers a dated record and falls back to listRecords order', () => {
    expect(
      read([
        rsvp('c', EVENT, RSVP_GOING),
        rsvp('b', EVENT, RSVP_INTERESTED, 'not a date'),
        rsvp('a', EVENT, RSVP_NOTGOING, '2026-01-01T00:00:00Z'),
      ])[EVENT],
    ).toEqual({status: RSVP_NOTGOING, rkeys: ['a', 'c', 'b']})
    expect(
      read([rsvp('c', EVENT, RSVP_GOING), rsvp('b', EVENT, RSVP_INTERESTED)])[
        EVENT
      ],
    ).toEqual({status: RSVP_GOING, rkeys: ['c', 'b']})
  })

  it('accumulates across pages', () => {
    expect(
      read(
        [rsvp('b', EVENT, RSVP_NOTGOING, '2026-01-01T00:00:00Z')],
        [rsvp('a', EVENT, RSVP_GOING, '2026-02-01T00:00:00Z')],
      )[EVENT],
    ).toEqual({status: RSVP_GOING, rkeys: ['a', 'b']})
  })

  it('skips records it cannot read', () => {
    expect(
      read([
        rsvp('a', undefined, RSVP_GOING),
        rsvp('b', EVENT, 'community.lexicon.calendar.rsvp#maybe'),
        {uri: 'at://did:plc:me/community.lexicon.calendar.rsvp/c', value: null},
      ]),
    ).toEqual({})
  })

  it('still cleans up an unreadable record, even the newest', () => {
    expect(
      read([
        rsvp('c', EVENT, 'garbage', '2026-03-01T00:00:00Z'),
        rsvp('b', EVENT, RSVP_GOING, '2026-02-01T00:00:00Z'),
      ])[EVENT],
    ).toEqual({status: RSVP_GOING, rkeys: ['b', 'c']})
  })
})

describe('planRsvpWrite', () => {
  it('creates a record for a first RSVP', () => {
    expect(planRsvpWrite([], RSVP_GOING)).toEqual({
      create: true,
      delete: [],
    })
  })

  it('updates the newest record and deletes its duplicates', () => {
    expect(planRsvpWrite(['c', 'b', 'a'], RSVP_GOING)).toEqual({
      put: 'c',
      create: false,
      delete: ['b', 'a'],
    })
  })

  it('deletes every record when removing the RSVP', () => {
    expect(planRsvpWrite(['c', 'b'], null)).toEqual({
      create: false,
      delete: ['c', 'b'],
    })
    expect(planRsvpWrite([], null)).toEqual({create: false, delete: []})
  })
})

describe('applyRsvpChange', () => {
  const event = {
    uri: EVENT,
    rsvpsCount: 5,
    rsvpsGoingCount: 3,
    rsvpsInterestedCount: 2,
  } as EventRecord

  it('counts a new RSVP', () => {
    expect(applyRsvpChange(event, null, RSVP_GOING)).toMatchObject({
      rsvpsCount: 6,
      rsvpsGoingCount: 4,
      rsvpsInterestedCount: 2,
    })
  })

  it('moves a changed RSVP between counts', () => {
    expect(applyRsvpChange(event, RSVP_GOING, RSVP_INTERESTED)).toMatchObject({
      rsvpsCount: 5,
      rsvpsGoingCount: 2,
      rsvpsInterestedCount: 3,
    })
  })

  it('uncounts a removed RSVP', () => {
    expect(applyRsvpChange(event, RSVP_INTERESTED, null)).toMatchObject({
      rsvpsCount: 4,
      rsvpsGoingCount: 3,
      rsvpsInterestedCount: 1,
    })
  })

  it('starts from zero when the index omitted a count, and never goes below', () => {
    const empty = {uri: EVENT} as EventRecord
    expect(applyRsvpChange(empty, null, RSVP_NOTGOING)).toMatchObject({
      rsvpsCount: 1,
      rsvpsNotgoingCount: 1,
    })
    expect(applyRsvpChange(empty, RSVP_GOING, null)).toMatchObject({
      rsvpsCount: 0,
      rsvpsGoingCount: 0,
    })
  })

  it('leaves the event alone when nothing changes', () => {
    expect(applyRsvpChange(event, RSVP_GOING, RSVP_GOING)).toBe(event)
  })
})

describe('getHydratedAttendees', () => {
  it('lists going before interested, once each, without not-going', () => {
    const event = {
      rsvps: {
        [RSVP_INTERESTED]: [{did: 'c'}, {did: 'a'}],
        [RSVP_NOTGOING]: [{did: 'z'}],
        [RSVP_GOING]: [{did: 'a'}, {did: 'b'}],
      },
    } as unknown as EventRecord
    expect(getHydratedAttendees(event)).toEqual(['a', 'b', 'c'])
  })

  it('skips null and malformed entries from the index', () => {
    const event = {
      rsvps: {
        [RSVP_GOING]: [null, {did: 'a'}, {}, 3],
        [RSVP_INTERESTED]: 'nope',
      },
    } as unknown as EventRecord
    expect(getHydratedAttendees(event)).toEqual(['a'])
  })

  it('is empty without hydrated RSVPs', () => {
    expect(getHydratedAttendees({} as EventRecord)).toEqual([])
  })
})
