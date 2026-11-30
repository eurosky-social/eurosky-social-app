import {type EventRecord, type RsvpStatus, type ViewerRsvp} from './types'

export const RSVP_GOING = 'community.lexicon.calendar.rsvp#going'
export const RSVP_INTERESTED = 'community.lexicon.calendar.rsvp#interested'
export const RSVP_NOTGOING = 'community.lexicon.calendar.rsvp#notgoing'

const STATUSES: RsvpStatus[] = [RSVP_GOING, RSVP_INTERESTED, RSVP_NOTGOING]

/**
 * Reads a status as records and indexes spell it: the full token, or the bare
 * word some indexes use as a key. Anything else is not a status we know.
 */
export function toRsvpStatus(value: unknown): RsvpStatus | undefined {
  if (typeof value !== 'string') return undefined
  return STATUSES.find(
    status => status === value || status.endsWith(`#${value}`),
  )
}

/** Pressing the status the viewer already has removes their RSVP. */
export function getNextRsvpStatus(
  current: RsvpStatus | undefined,
  pressed: RsvpStatus,
): RsvpStatus | null {
  return current === pressed ? null : pressed
}

/**
 * Collects the viewer's RSVPs per event from their RSVP records, newest first
 * as `listRecords` returns them. The newest record wins; older ones for the
 * same event are kept as duplicates to clean up on the next change.
 */
export function collectViewerRsvps(
  records: {uri: string; value: unknown}[],
  into: Record<string, ViewerRsvp> = {},
): Record<string, ViewerRsvp> {
  for (const record of records) {
    const value = record.value as {
      status?: unknown
      subject?: {uri?: unknown}
    } | null
    const eventUri = value?.subject?.uri
    const status = toRsvpStatus(value?.status)
    const rkey = record.uri.split('/').pop()
    if (typeof eventUri !== 'string' || !rkey) continue
    const existing = into[eventUri]
    if (existing) {
      existing.rkeys.push(rkey)
    } else if (status) {
      into[eventUri] = {status, rkeys: [rkey]}
    }
  }
  return into
}

export type RsvpWritePlan = {
  /** Record key to overwrite with the new status. */
  put?: string
  /** Whether to create a new record. */
  create: boolean
  /** Record keys to delete. */
  delete: string[]
}

/**
 * The writes that take the viewer from `prev` to `next`: update the newest
 * record (or create one) and delete any duplicates, or delete everything when
 * removing the RSVP.
 */
export function planRsvpWrite(
  prev: ViewerRsvp | undefined,
  next: RsvpStatus | null,
): RsvpWritePlan {
  const rkeys = prev?.rkeys ?? []
  if (!next) return {create: false, delete: rkeys}
  const [newest, ...duplicates] = rkeys
  return newest
    ? {put: newest, create: false, delete: duplicates}
    : {create: true, delete: []}
}

const COUNT_FIELDS = {
  [RSVP_GOING]: 'rsvpsGoingCount',
  [RSVP_INTERESTED]: 'rsvpsInterestedCount',
  [RSVP_NOTGOING]: 'rsvpsNotgoingCount',
} as const satisfies Record<RsvpStatus, keyof EventRecord>

/**
 * Returns a copy of the event with its RSVP counts adjusted for the viewer
 * changing their RSVP from `prev` to `next` (null meaning no RSVP).
 */
export function applyRsvpChange<T extends EventRecord>(
  event: T,
  prev: RsvpStatus | null,
  next: RsvpStatus | null,
): T {
  if (prev === next) return event
  const updated = {...event}
  const adjust = (
    field: 'rsvpsCount' | (typeof COUNT_FIELDS)[RsvpStatus],
    delta: number,
  ) => {
    updated[field] = Math.max(0, (updated[field] ?? 0) + delta)
  }
  adjust('rsvpsCount', (next ? 1 : 0) - (prev ? 1 : 0))
  if (prev) adjust(COUNT_FIELDS[prev], -1)
  if (next) adjust(COUNT_FIELDS[next], 1)
  return updated
}

/**
 * DIDs of people going, then interested, as hydrated by the index, without
 * duplicates.
 */
export function getHydratedAttendees(event: EventRecord): string[] {
  const dids = new Set<string>()
  for (const status of [RSVP_GOING, RSVP_INTERESTED] as const) {
    for (const rsvp of event.rsvps?.[status] ?? []) {
      if (typeof rsvp.did === 'string') dids.add(rsvp.did)
    }
  }
  return [...dids]
}
