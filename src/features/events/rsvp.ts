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

/** One of the viewer's RSVP records, as read from their repo. */
export type RsvpEntry = {
  rkey: string
  status?: RsvpStatus
  /** Milliseconds, or NaN when the record has no usable `createdAt`. */
  createdAt: number
  /** Position among the event's records in `listRecords` order. */
  order: number
}

/**
 * Collects the viewer's RSVP records per event. Pass every page's records
 * through the same `into`, then read the result with `resolveViewerRsvps`.
 */
export function collectViewerRsvps(
  records: {uri: string; value: unknown}[],
  into: Record<string, RsvpEntry[]> = {},
): Record<string, RsvpEntry[]> {
  for (const record of records) {
    const value = record.value as {
      status?: unknown
      subject?: {uri?: unknown}
      createdAt?: unknown
    } | null
    const eventUri = value?.subject?.uri
    const rkey = record.uri.split('/').pop()
    if (typeof eventUri !== 'string' || !rkey) continue
    const entries = (into[eventUri] ??= [])
    entries.push({
      rkey,
      status: toRsvpStatus(value?.status),
      createdAt:
        typeof value?.createdAt === 'string'
          ? Date.parse(value.createdAt)
          : NaN,
      order: entries.length,
    })
  }
  return into
}

/**
 * The viewer's RSVP per event: the newest record by `createdAt` with a status
 * we know wins. Record keys don't say which is newer: `listRecords` sorts by
 * them, and other apps use keys that aren't timestamps. Records without a
 * usable `createdAt` fall back to `listRecords` order, after dated ones. Every
 * record's key is kept, newest first, so duplicates get cleaned up.
 */
export function resolveViewerRsvps(
  collected: Record<string, RsvpEntry[]>,
): Record<string, ViewerRsvp> {
  const rsvps: Record<string, ViewerRsvp> = {}
  for (const [eventUri, entries] of Object.entries(collected)) {
    const sorted = [...entries].sort((x, y) => {
      const xDated = !isNaN(x.createdAt)
      const yDated = !isNaN(y.createdAt)
      if (xDated && yDated && x.createdAt !== y.createdAt) {
        return y.createdAt - x.createdAt
      }
      if (xDated !== yDated) return xDated ? -1 : 1
      return x.order - y.order
    })
    const winner = sorted.find(entry => entry.status)
    if (!winner?.status) continue
    rsvps[eventUri] = {
      status: winner.status,
      rkeys: [
        winner.rkey,
        ...sorted.filter(e => e !== winner).map(e => e.rkey),
      ],
    }
  }
  return rsvps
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
 * The writes that set the viewer's RSVP to `next`, given the keys of their
 * records to the event, newest first: update the newest (or create one) and
 * delete the others, or delete them all when removing the RSVP.
 */
export function planRsvpWrite(
  rkeys: string[],
  next: RsvpStatus | null,
): RsvpWritePlan {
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
    const list: unknown = event.rsvps?.[status]
    for (const rsvp of Array.isArray(list) ? list : []) {
      const did = (rsvp as {did?: unknown} | null)?.did
      if (typeof did === 'string') dids.add(did)
    }
  }
  return [...dids]
}
