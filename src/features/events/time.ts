import {type I18n} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {type ParsedEvent} from './record'

export type EventPhase = 'upcoming' | 'ongoing' | 'past'

/** Most events don't publish an end time; treat them as running this long. */
const ASSUMED_DURATION_MS = 4 * 60 * 60 * 1000

/** Whether the event is still to come, happening now or over. */
export function getEventPhase(
  event: Pick<ParsedEvent, 'startsAt' | 'endsAt'>,
  now: Date,
): EventPhase | undefined {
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
    'startsAt' | 'endsAt' | 'timezone' | 'mode' | 'placeName' | 'address'
  >,
  {now = new Date(), viewerTimeZone}: Options = {},
): EventTime | undefined {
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
  const sameYear = yearOf(start) === yearOf(now)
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

/**
 * A readable name for a timezone: the city of an IANA zone
 * (`America/New_York` -> “New York”), or the zone's short name for zones that
 * aren't a place, such as `UTC`.
 */
export function getTimeZonePlace(
  i18n: I18n,
  timeZone: string,
  at: Date,
): string {
  const segments = timeZone.split('/')
  if (segments.length > 1 && segments[0] !== 'Etc') {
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
