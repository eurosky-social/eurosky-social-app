import {setupI18n} from '@lingui/core'

import {parseEvent} from '../record'
import {formatEventTime, getEventPhase, getTimeZonePlace} from '../time'

const i18n = setupI18n({locale: 'en', messages: {en: {}}})

/** Narrow no-break spaces vary by ICU version; compare with plain spaces. */
function plain(text: string | undefined) {
  return text?.replace(/[\u202f\u00a0]/g, ' ')
}

const NOW = new Date('2026-11-30T12:00:00Z')

function event(fields: Record<string, unknown>) {
  return parseEvent({name: 'Meetup', ...fields})!
}

describe('getEventPhase', () => {
  const timed = event({
    startsAt: '2026-12-04T17:00:00Z',
    endsAt: '2026-12-04T20:00:00Z',
  })

  it('is upcoming before the start', () => {
    expect(getEventPhase(timed, new Date('2026-12-04T16:59:59Z'))).toBe(
      'upcoming',
    )
  })

  it('is ongoing from the start until the end', () => {
    expect(getEventPhase(timed, new Date('2026-12-04T17:00:00Z'))).toBe(
      'ongoing',
    )
    expect(getEventPhase(timed, new Date('2026-12-04T19:59:59Z'))).toBe(
      'ongoing',
    )
  })

  it('is past from the end', () => {
    expect(getEventPhase(timed, new Date('2026-12-04T20:00:00Z'))).toBe('past')
  })

  it('assumes four hours when the event has no end', () => {
    const open = event({startsAt: '2026-12-04T17:00:00Z'})
    expect(getEventPhase(open, new Date('2026-12-04T20:59:00Z'))).toBe(
      'ongoing',
    )
    expect(getEventPhase(open, new Date('2026-12-04T21:00:00Z'))).toBe('past')
  })

  it('is unknown without a start', () => {
    expect(getEventPhase(event({}), NOW)).toBeUndefined()
  })
})

describe('formatEventTime', () => {
  const amsterdam = {
    startsAt: '2026-12-04T17:00:00.000Z',
    endsAt: '2026-12-04T20:00:00.000Z',
    timezone: 'Europe/Amsterdam',
    mode: 'community.lexicon.calendar.event#inperson',
  }

  it('shows the time in the viewer’s timezone', () => {
    const time = formatEventTime(i18n, event(amsterdam), {
      now: NOW,
      viewerTimeZone: 'America/New_York',
    })
    expect(plain(time?.viewer)).toBe('Fri, Dec 4, 12:00 PM – 3:00 PM')
  })

  it('adds the time where the event is when it reads differently', () => {
    const time = formatEventTime(i18n, event(amsterdam), {
      now: NOW,
      viewerTimeZone: 'America/New_York',
    })
    expect(plain(time?.local)).toBe(
      'Fri, Dec 4, 6:00 PM – 9:00 PM in Amsterdam',
    )
  })

  it('shows one time to a viewer on the same clock', () => {
    const time = formatEventTime(i18n, event(amsterdam), {
      now: NOW,
      viewerTimeZone: 'Europe/Berlin',
    })
    expect(plain(time?.viewer)).toBe('Fri, Dec 4, 6:00 PM – 9:00 PM')
    expect(time?.local).toBeUndefined()
  })

  it('shows only the viewer’s time for an online event', () => {
    const time = formatEventTime(
      i18n,
      event({...amsterdam, mode: 'community.lexicon.calendar.event#virtual'}),
      {now: NOW, viewerTimeZone: 'America/New_York'},
    )
    expect(plain(time?.viewer)).toBe('Fri, Dec 4, 12:00 PM – 3:00 PM')
    expect(time?.local).toBeUndefined()
  })

  it('still adds the time there for an “online” event that names a place', () => {
    const time = formatEventTime(
      i18n,
      event({
        ...amsterdam,
        mode: 'community.lexicon.calendar.event#virtual',
        locations: [
          {$type: 'community.lexicon.location.address', locality: 'Amsterdam'},
        ],
      }),
      {now: NOW, viewerTimeZone: 'America/New_York'},
    )
    expect(plain(time?.local)).toBe(
      'Fri, Dec 4, 6:00 PM – 9:00 PM in Amsterdam',
    )
  })

  it('shows only the viewer’s time when the event names no timezone', () => {
    const time = formatEventTime(
      i18n,
      event({...amsterdam, timezone: undefined}),
      {now: NOW, viewerTimeZone: 'Asia/Tokyo'},
    )
    expect(plain(time?.viewer)).toBe('Sat, Dec 5, 2:00 AM – 5:00 AM')
    expect(time?.local).toBeUndefined()
  })

  it('shows just the start without an end', () => {
    const time = formatEventTime(
      i18n,
      event({startsAt: '2026-12-04T17:00:00Z'}),
      {now: NOW, viewerTimeZone: 'UTC'},
    )
    expect(plain(time?.viewer)).toBe('Fri, Dec 4, 5:00 PM')
  })

  it('gives the end its own date when it is on another day', () => {
    const time = formatEventTime(
      i18n,
      event({
        startsAt: '2026-12-04T17:00:00Z',
        endsAt: '2026-12-06T14:00:00Z',
      }),
      {now: NOW, viewerTimeZone: 'UTC'},
    )
    expect(plain(time?.viewer)).toBe(
      'Fri, Dec 4, 5:00 PM – Sun, Dec 6, 2:00 PM',
    )
  })

  it('decides “same day” in the timezone shown, not in UTC', () => {
    // 23:00 – 01:00 UTC is one evening in New York and two days in Amsterdam.
    const late = event({
      ...amsterdam,
      startsAt: '2026-12-04T23:00:00Z',
      endsAt: '2026-12-05T01:00:00Z',
    })
    const time = formatEventTime(i18n, late, {
      now: NOW,
      viewerTimeZone: 'America/New_York',
    })
    expect(plain(time?.viewer)).toBe('Fri, Dec 4, 6:00 PM – 8:00 PM')
    expect(plain(time?.local)).toBe(
      'Sat, Dec 5, 12:00 AM – 2:00 AM in Amsterdam',
    )
  })

  it('names the year when it is not this one', () => {
    const time = formatEventTime(
      i18n,
      event({startsAt: '2027-04-29T07:00:00Z'}),
      {now: NOW, viewerTimeZone: 'UTC'},
    )
    expect(plain(time?.viewer)).toBe('Thu, Apr 29, 2027, 7:00 AM')
  })

  it('is undefined without a start', () => {
    expect(formatEventTime(i18n, event({}))).toBeUndefined()
  })
})

describe('getTimeZonePlace', () => {
  it('names the city of a timezone', () => {
    expect(getTimeZonePlace(i18n, 'America/New_York', NOW)).toBe('New York')
    expect(getTimeZonePlace(i18n, 'America/Argentina/Buenos_Aires', NOW)).toBe(
      'Buenos Aires',
    )
  })

  it('falls back to the zone’s short name when it is not a place', () => {
    expect(getTimeZonePlace(i18n, 'UTC', NOW)).toBe('UTC')
    expect(getTimeZonePlace(i18n, 'Etc/GMT+5', NOW)).toBe('GMT-5')
  })
})
