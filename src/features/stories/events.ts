import {type DutchEvent} from '#/features/news/dutch/types'

/** A date's day in the reader's own time zone, `YYYY-MM-DD`. */
export function localDay(date: Date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * A story's events, newest day first. The service documents day order but
 * has sent most recent first too, so the app sorts. Events of the same day
 * keep the order they came in.
 */
export function sortEventsNewestFirst<T extends Pick<DutchEvent, 'day'>>(
  events: readonly T[],
): T[] {
  return events
    .map((event, index) => ({event, index}))
    .sort(
      (x, y) =>
        (x.event.day < y.event.day ? 1 : x.event.day > y.event.day ? -1 : 0) ||
        x.index - y.index,
    )
    .map(({event}) => event)
}
