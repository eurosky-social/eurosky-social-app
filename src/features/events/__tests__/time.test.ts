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

  it('names the year of both ends when the event crosses into the next', () => {
    const time = formatEventTime(
      i18n,
      event({
        startsAt: '2026-12-31T22:00:00Z',
        endsAt: '2027-01-01T03:00:00Z',
      }),
      {now: NOW, viewerTimeZone: 'UTC'},
    )
    expect(plain(time?.viewer)).toBe(
      'Thu, Dec 31, 2026, 10:00 PM – Fri, Jan 1, 2027, 3:00 AM',
    )
  })

  it('is undefined without a start', () => {
    expect(formatEventTime(i18n, event({}))).toBeUndefined()
  })
})

describe('all-day events', () => {
  it('shows a bare date as that day, wherever the viewer is', () => {
    const day = event({startsAt: '2026-12-04'})
    expect(day.allDay).toEqual({start: '2026-12-04', end: '2026-12-04'})
    for (const viewerTimeZone of ['America/New_York', 'Pacific/Auckland']) {
      expect(
        plain(formatEventTime(i18n, day, {now: NOW, viewerTimeZone})?.viewer),
      ).toBe('Fri, Dec 4')
    }
  })

  it('shows a range of bare dates, the end included', () => {
    const days = event({startsAt: '2026-12-04', endsAt: '2026-12-06'})
    expect(plain(formatEventTime(i18n, days, {now: NOW})?.viewer)).toBe(
      'Fri, Dec 4 – Sun, Dec 6',
    )
  })

  it('reads midnight to midnight as whole days, without times', () => {
    // As atmo.rsvp has them: no timezone, an offset on each end.
    const days = event({
      startsAt: '2026-11-30T00:00:00-05:00',
      endsAt: '2026-12-01T00:00:00-05:00',
    })
    expect(days.allDay).toEqual({start: '2026-11-30', end: '2026-11-30'})
    const time = formatEventTime(i18n, days, {
      now: NOW,
      viewerTimeZone: 'Europe/Amsterdam',
    })
    expect(plain(time?.viewer)).toBe('Mon, Nov 30')
    expect(time?.local).toBeUndefined()
  })

  it('names the year when the days are not this year’s', () => {
    const days = event({startsAt: '2026-12-30', endsAt: '2027-01-02'})
    expect(plain(formatEventTime(i18n, days, {now: NOW})?.viewer)).toBe(
      'Wed, Dec 30, 2026 – Sat, Jan 2, 2027',
    )
  })

  it('is on for the whole day in the viewer’s own calendar', () => {
    const day = event({startsAt: '2026-12-04'})
    const at = (iso: string, tz: string) =>
      getEventPhase(day, new Date(iso), tz)
    expect(at('2026-12-04T04:00:00Z', 'America/New_York')).toBe('upcoming')
    expect(at('2026-12-05T04:00:00Z', 'America/New_York')).toBe('ongoing')
    expect(at('2026-12-05T05:00:00Z', 'America/New_York')).toBe('past')
  })

  it('keeps an evening that starts at midnight as a timed event', () => {
    const night = event({
      startsAt: '2026-12-05T00:00:00Z',
      endsAt: '2026-12-05T03:00:00Z',
    })
    expect(night.allDay).toBeUndefined()
  })
})

describe('parsing times', () => {
  it.each([
    '1',
    'December 4, 2026',
    '2026-13-01',
    '2026-02-30',
    '2026-12-04T25:00Z',
  ])('rejects %p', startsAt => {
    expect(event({startsAt}).startsAt).toBeUndefined()
  })

  it('reads ISO 8601 date-times with any offset', () => {
    expect(event({startsAt: '2026-12-04T18:00:00+01:00'}).startsAt).toEqual(
      new Date('2026-12-04T17:00:00Z'),
    )
    expect(event({startsAt: '2026-12-04T17:00:00.123Z'}).startsAt).toEqual(
      new Date('2026-12-04T17:00:00.000Z'),
    )
    expect(event({startsAt: '2026-12-04T17:00'}).startsAt).toEqual(
      new Date('2026-12-04T17:00:00Z'),
    )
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
    expect(getTimeZonePlace(i18n, 'US/Eastern', NOW)).toBe('EST')
    // Not “Mountain”: legacy zones aren't named after a place.
    expect(getTimeZonePlace(i18n, 'Canada/Mountain', NOW)).toMatch(/^M[SD]T$/)
  })
})
