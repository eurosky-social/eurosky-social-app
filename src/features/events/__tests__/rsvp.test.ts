import {
  applyRsvpChange,
  collectViewerRsvps,
  getHydratedAttendees,
  getNextRsvpStatus,
  planRsvpWrite,
  RSVP_GOING,
  RSVP_INTERESTED,
  RSVP_NOTGOING,
  toRsvpStatus,
} from '../rsvp'
import {type EventRecord} from '../types'

const EVENT = 'at://did:plc:host/community.lexicon.calendar.event/1'
const OTHER = 'at://did:plc:host/community.lexicon.calendar.event/2'

function rsvp(rkey: string, eventUri: unknown, status: unknown) {
  return {
    uri: `at://did:plc:me/community.lexicon.calendar.rsvp/${rkey}`,
    value: {status, subject: {uri: eventUri}},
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
  it('keeps the newest status per event and every record key', () => {
    const rsvps = collectViewerRsvps([
      rsvp('c', EVENT, RSVP_INTERESTED),
      rsvp('b', OTHER, RSVP_GOING),
      rsvp('a', EVENT, RSVP_GOING),
    ])
    expect(rsvps).toEqual({
      [EVENT]: {status: RSVP_INTERESTED, rkeys: ['c', 'a']},
      [OTHER]: {status: RSVP_GOING, rkeys: ['b']},
    })
  })

  it('accumulates across pages', () => {
    const rsvps = collectViewerRsvps([rsvp('b', EVENT, RSVP_GOING)])
    collectViewerRsvps([rsvp('a', EVENT, RSVP_NOTGOING)], rsvps)
    expect(rsvps[EVENT]).toEqual({status: RSVP_GOING, rkeys: ['b', 'a']})
  })

  it('skips records it cannot read', () => {
    const rsvps = collectViewerRsvps([
      rsvp('a', undefined, RSVP_GOING),
      rsvp('b', EVENT, 'community.lexicon.calendar.rsvp#maybe'),
      {uri: 'at://did:plc:me/community.lexicon.calendar.rsvp/c', value: null},
    ])
    expect(rsvps).toEqual({})
  })

  it('still cleans up an unreadable duplicate of a known RSVP', () => {
    const rsvps = collectViewerRsvps([
      rsvp('b', EVENT, RSVP_GOING),
      rsvp('a', EVENT, 'garbage'),
    ])
    expect(rsvps[EVENT]).toEqual({status: RSVP_GOING, rkeys: ['b', 'a']})
  })
})

describe('planRsvpWrite', () => {
  it('creates a record for a first RSVP', () => {
    expect(planRsvpWrite(undefined, RSVP_GOING)).toEqual({
      create: true,
      delete: [],
    })
  })

  it('updates the newest record and deletes its duplicates', () => {
    expect(
      planRsvpWrite({status: RSVP_GOING, rkeys: ['c', 'b', 'a']}, RSVP_GOING),
    ).toEqual({put: 'c', create: false, delete: ['b', 'a']})
  })

  it('deletes every record when removing the RSVP', () => {
    expect(
      planRsvpWrite({status: RSVP_GOING, rkeys: ['c', 'b']}, null),
    ).toEqual({create: false, delete: ['c', 'b']})
    expect(planRsvpWrite(undefined, null)).toEqual({create: false, delete: []})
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

  it('is empty without hydrated RSVPs', () => {
    expect(getHydratedAttendees({} as EventRecord)).toEqual([])
  })
})
