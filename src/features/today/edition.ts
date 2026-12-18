/** Local hour the morning edition starts. */
export const MORNING_EDITION_HOUR = 5
/** Local hour the evening edition starts. */
export const EVENING_EDITION_HOUR = 17

export type EditionKind = 'morning' | 'evening'

/** The part of the day a greeting names. */
export type DayPart = 'morning' | 'afternoon' | 'evening'

export type Edition = {
  kind: EditionKind
  dayPart: DayPart
  /** When the next edition arrives, local time. */
  next: Date
}

/**
 * Which edition a local time falls in, and when the next one arrives. The
 * morning edition runs 05:00 to 17:00, the evening edition 17:00 to 05:00 the
 * next day. Greetings follow the clock rather than the edition, so the
 * morning edition says "Good afternoon" after noon.
 */
export function editionAt(now: Date): Edition {
  const hour = now.getHours()
  const kind: EditionKind =
    hour >= MORNING_EDITION_HOUR && hour < EVENING_EDITION_HOUR
      ? 'morning'
      : 'evening'
  const dayPart: DayPart =
    hour >= MORNING_EDITION_HOUR && hour < 12
      ? 'morning'
      : hour >= 12 && hour < EVENING_EDITION_HOUR
        ? 'afternoon'
        : 'evening'
  const next = new Date(now)
  next.setMinutes(0, 0, 0)
  if (kind === 'morning') {
    next.setHours(EVENING_EDITION_HOUR)
  } else {
    if (hour >= EVENING_EDITION_HOUR) next.setDate(next.getDate() + 1)
    next.setHours(MORNING_EDITION_HOUR)
  }
  return {kind, dayPart, next}
}

/**
 * The name to greet the reader by: their whole Bluesky display name, with
 * stray spaces tidied. Undefined without one, so the greeting stands alone.
 */
export function greetingName(displayName: string | undefined | null) {
  return displayName?.trim().replace(/\s+/g, ' ') || undefined
}
