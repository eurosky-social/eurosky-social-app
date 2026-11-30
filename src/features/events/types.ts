/*
 * Response types for the events index (a contrail instance). Its lexicons are
 * not published, so these are written from its responses. Records come
 * verbatim from the network, so every field of a record value is untrusted:
 * read them through `parseEvent` in `record.ts`.
 */

type RsvpToken<T extends string> = `community.lexicon.calendar.rsvp#${T}`

export type RsvpStatus = RsvpToken<'going' | 'interested' | 'notgoing'>

export type Blob = {
  $type?: 'blob'
  ref?: {$link?: string}
  mimeType?: string
  size?: number
}

/** A profile entry, present when `profiles=true` is passed. */
export type EventProfile = {
  did: string
  handle?: string
  value?: {
    displayName?: string
    avatar?: Blob
  }
}

/** The raw `community.lexicon.calendar.rsvp` record. */
export type RsvpRecordValue = {
  $type?: 'community.lexicon.calendar.rsvp'
  status?: string
  subject?: {uri?: string; cid?: string}
  createdAt?: string
}

/** Fields common to every indexed record. */
type IndexedRecord<V> = {
  uri: string
  cid: string
  /** DID of the repo the record lives in. */
  did: string
  rkey: string
  value: V
}

export type RsvpRecord = IndexedRecord<RsvpRecordValue>

export type EventRecord = IndexedRecord<Record<string, unknown>> & {
  /** RSVP counts are omitted when zero. */
  rsvpsCount?: number
  rsvpsGoingCount?: number
  rsvpsInterestedCount?: number
  rsvpsNotgoingCount?: number
  /**
   * Present only with `hydrateRsvps=N`. Normalised to full status tokens by
   * the API client: instances differ in how they key these.
   */
  rsvps?: Partial<Record<RsvpStatus, Pick<RsvpRecord, 'did'>[]>>
}

export type ListResponse<T> = {
  records: T[]
  /** Present only when another page exists. */
  cursor?: string
  profiles?: EventProfile[]
}

export type GetRecordResponse<T> = T & {profiles?: EventProfile[]}

/** Filters shared by the index's event list endpoints. */
export type EventListParams = {
  startsAtMin?: string
  startsAtMax?: string
  search?: string
  /** Only events with at least this many RSVPs of any status. */
  rsvpsCountMin?: number
  sort?: 'startsAt' | 'createdAt' | 'rsvpsCount' | 'rsvpsGoingCount'
  order?: 'asc' | 'desc'
  profiles?: boolean
  hydrateRsvps?: number
  limit?: number
  cursor?: string
}

/**
 * An event as the app shows it: the record plus what the index knows about
 * it. When the index can't be reached the record comes from the host's PDS
 * and `counted` is false: there are no counts or attendees then.
 */
export type EventData = GetRecordResponse<EventRecord> & {
  counted: boolean
}

/** The signed-in user's RSVP to one event, read from their own repo. */
export type ViewerRsvp = {
  status: RsvpStatus
  /**
   * Record keys of every RSVP record the user has for this event, newest
   * first. Other clients can leave duplicates behind: we update the newest and
   * delete the others.
   */
  rkeys: string[]
}

/** The signed-in user's RSVPs, keyed by event AT-URI. */
export type ViewerRsvps = Record<string, ViewerRsvp>
