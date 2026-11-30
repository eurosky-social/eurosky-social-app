import {type I18n} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {type ParsedEvent} from './record'

export type EventPhase = 'upcoming' | 'ongoing' | 'past'

/** Most events don't publish an end time; treat them as running this long. */
const ASSUMED_DURATION_MS = 4 * 60 * 60 * 1000

/** `date`'s calendar day in `timeZone` (the device's by default). */
function dayIn(date: Date, timeZone?: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone,
    }).formatToParts(date)
    const get = (type: string) => parts.find(p => p.type === type)?.value
    return `${get('year')}-${get('month')}-${get('day')}`
  } catch {
    // Not every JS engine the app runs on has formatToParts.
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    return local.toISOString().slice(0, 10)
  }
}

/**
 * Whether the event is still to come, happening now or over. All-day events
 * go by the viewer's calendar day.
 */
export function getEventPhase(
  event: Pick<ParsedEvent, 'startsAt' | 'endsAt' | 'allDay'>,
  now: Date,
  viewerTimeZone?: string,
): EventPhase | undefined {
  if (event.allDay) {
    const today = dayIn(now, viewerTimeZone)
    if (today < event.allDay.start) return 'upcoming'
    return today <= event.allDay.end ? 'ongoing' : 'past'
  }
  if (!event.startsAt) return undefined
  if (now < event.startsAt) return 'upcoming'
  const end =
    event.endsAt ?? new Date(event.startsAt.getTime() + ASSUMED_DURATION_MS)
  return now < end ? 'ongoing' : 'past'
}

type Options = {
  now?: Date
  /** The viewer's timezone. Defaults to the device's; set in tests. */
  viewerTimeZone?: string
}

export type EventTime = {
  /** Start and end in the viewer's timezone. */
  viewer: string
  /**
   * Start and end where the event happens, e.g. “Fri, Dec 4, 6:00 – 9:00 PM
   * in Amsterdam”. Only set for events with a place and a timezone whose
   * clock differs from the viewer's.
   */
  local?: string
}

/**
 * When the event is, in the viewer's timezone, plus the time where it happens
 * when that reads differently. Online events with no place skip the latter:
 * for them only the viewer's own time matters.
 */
export function formatEventTime(
  i18n: I18n,
  event: Pick<
    ParsedEvent,
    | 'startsAt'
    | 'endsAt'
    | 'allDay'
    | 'timezone'
    | 'mode'
    | 'placeName'
    | 'address'
  >,
  {now = new Date(), viewerTimeZone}: Options = {},
): EventTime | undefined {
  // The same days wherever the viewer is, so there's no other time to show.
  if (event.allDay) return {viewer: formatDays(i18n, event.allDay, now)}
  if (!event.startsAt) return undefined
  const viewer = formatRange(i18n, event, now, viewerTimeZone)
  const isOnlineOnly =
    event.mode === 'virtual' && !event.placeName && !event.address
  if (!event.timezone || isOnlineOnly) return {viewer}

  const there = formatRange(i18n, event, now, event.timezone)
  if (there === viewer) return {viewer}
  const place = getTimeZonePlace(i18n, event.timezone, event.startsAt)
  return {
    viewer,
    local: i18n._(
      msg({
        message: `${there} in ${place}`,
        comment:
          'When an event happens in its own timezone, e.g. “Fri, Dec 4, 6:00 – 9:00 PM in Amsterdam”. The place is a city or a timezone name like “UTC”.',
      }),
    ),
  }
}

function formatRange(
  i18n: I18n,
  {startsAt, endsAt}: Pick<ParsedEvent, 'startsAt' | 'endsAt'>,
  now: Date,
  timeZone: string | undefined,
): string {
  const start = startsAt!
  const dayKey = (date: Date) =>
    i18n.date(date, {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      timeZone,
    })
  const yearOf = (date: Date) => i18n.date(date, {year: 'numeric', timeZone})
  const sameYear =
    yearOf(start) === yearOf(now) &&
    (!endsAt || yearOf(endsAt) === yearOf(start))
  const dateTime: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: sameYear ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }
  const startText = i18n.date(start, dateTime)
  if (!endsAt) return startText

  const endText =
    dayKey(endsAt) === dayKey(start)
      ? i18n.date(endsAt, {hour: 'numeric', minute: '2-digit', timeZone})
      : i18n.date(endsAt, dateTime)
  return i18n._(
    msg({
      message: `${startText} – ${endText}`,
      comment:
        'Time range of an event, e.g. “Fri, Dec 4, 6:00 – 9:00 PM” or “Fri, Dec 4, 6:00 PM – Sun, Dec 6, 2:00 PM”',
    }),
  )
}

/** The days of an all-day event, e.g. “Fri, Dec 4 – Sun, Dec 6”. */
function formatDays(
  i18n: I18n,
  {start, end}: NonNullable<ParsedEvent['allDay']>,
  now: Date,
): string {
  // Midday UTC is the same day in UTC, which formats it.
  const startDate = new Date(`${start}T12:00:00Z`)
  const endDate = new Date(`${end}T12:00:00Z`)
  const thisYear = dayIn(now).slice(0, 4)
  const showYear =
    start.slice(0, 4) !== thisYear || end.slice(0, 4) !== thisYear
  const format: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: showYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  }
  const startText = i18n.date(startDate, format)
  if (start === end) return startText
  const endText = i18n.date(endDate, format)
  return i18n._(
    msg({
      message: `${startText} – ${endText}`,
      comment:
        'Days of an event that lasts whole days, e.g. “Fri, Dec 4 – Sun, Dec 6”',
    }),
  )
}

/** IANA areas whose zones are named after a city or an island. */
const GEOGRAPHIC_AREAS = [
  'Africa',
  'America',
  'Antarctica',
  'Arctic',
  'Asia',
  'Atlantic',
  'Australia',
  'Europe',
  'Indian',
  'Pacific',
]

/**
 * A readable name for a timezone: the city of an IANA zone
 * (`America/New_York` -> “New York”), or the zone's short name for zones that
 * aren't a place, such as `UTC` or the legacy `US/Eastern`.
 */
export function getTimeZonePlace(
  i18n: I18n,
  timeZone: string,
  at: Date,
): string {
  const segments = timeZone.split('/')
  if (segments.length > 1 && GEOGRAPHIC_AREAS.includes(segments[0])) {
    return segments[segments.length - 1].replace(/_/g, ' ')
  }
  try {
    const parts = new Intl.DateTimeFormat(i18n.locale, {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(at)
    return parts.find(part => part.type === 'timeZoneName')?.value ?? timeZone
  } catch {
    // Not every JS engine the app runs on has formatToParts.
    return timeZone
  }
}
