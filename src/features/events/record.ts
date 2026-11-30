/*
 * Events come from many apps, so every field of the record except `name` is
 * optional and malformed values are dropped rather than failing the event.
 */

export type EventMode = 'inperson' | 'virtual' | 'hybrid'
export type EventStatus =
  'planned' | 'scheduled' | 'rescheduled' | 'cancelled' | 'postponed'

export type EventLink = {uri: string; name?: string}

export type EventImage = {
  /** CID of the image blob in the host's repo. */
  cid: string
  alt?: string
  /** Width divided by height, when the record says. */
  aspectRatio?: number
  /** Whether the host marked it as the event's banner, i.e. a wide image. */
  isBanner: boolean
}

/** Calendar days, as `YYYY-MM-DD`. */
export type AllDay = {
  start: string
  /** The last day, inclusive; the same as `start` for a one-day event. */
  end: string
}

export type ParsedEvent = {
  name: string
  description?: string
  startsAt?: Date
  /** Only set when after `startsAt`. */
  endsAt?: Date
  /**
   * Set for events that take whole days rather than hours: a start given as
   * a bare date, or a start and end both at midnight. They're shown as dates,
   * the same days wherever the viewer is.
   */
  allDay?: AllDay
  /** A valid IANA timezone, e.g. `Europe/Amsterdam`. */
  timezone?: string
  mode?: EventMode
  status?: EventStatus
  /** The venue's name, e.g. “Internet Archive Europe”. */
  placeName?: string
  /** The street address, e.g. “Oudeschans 16, Amsterdam, NL”. */
  address?: string
  /** Where to join online, for virtual and hybrid events. */
  onlineUrl?: string
  /** Other web links, e.g. tickets or the event's website. */
  links: EventLink[]
  image?: EventImage
}

const TOKEN_PREFIX = 'community.lexicon.calendar.event#'
const DAY_MS = 24 * 60 * 60 * 1000

/*
 * Records come from anyone. Long enough for any real event, short enough that
 * rendering one can't stall the screen.
 */
export const MAX_NAME_LENGTH = 300
export const MAX_DESCRIPTION_LENGTH = 5000
export const MAX_PLACE_LENGTH = 300
export const MAX_LINKS = 10
/** Entries of `locations` and `uris` looked at, of any kind. */
const MAX_ITEMS_READ = 50

/**
 * A CID as blob refs carry it: CIDv1 in base32 (`bafk…`) or CIDv0 (`Qm…`).
 * It goes into an image URL, so nothing else gets through.
 */
const CID_RE = /^(b[a-z2-7]{20,200}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/

export function isValidCid(value: unknown): value is string {
  return typeof value === 'string' && CID_RE.test(value)
}
const MODES: EventMode[] = ['inperson', 'virtual', 'hybrid']
const STATUSES: EventStatus[] = [
  'planned',
  'scheduled',
  'rescheduled',
  'cancelled',
  'postponed',
]

function asObject(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function asString(
  value: unknown,
  maxLength = MAX_PLACE_LENGTH,
): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (!trimmed) return undefined
  if (trimmed.length <= maxLength) return trimmed
  // Don't cut a surrogate pair in half.
  const end = /[\uD800-\uDBFF]/.test(trimmed[maxLength - 1])
    ? maxLength - 1
    : maxLength
  return `${trimmed.slice(0, end).trimEnd()}…`
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const DATE_TIME_RE =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/i

type ParsedDate = {
  date: Date
  /** The calendar day as written, `YYYY-MM-DD`. */
  day: string
  /** Whether it was a bare date. */
  dateOnly: boolean
  /** Whether it was a time of exactly midnight. */
  midnight: boolean
}

/** Whether `day` (`YYYY-MM-DD`) is a real calendar day. */
function isRealDay(day: string): boolean {
  const match = DATE_RE.exec(day)
  if (!match) return false
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]))
  return date.toISOString().slice(0, 10) === day
}

/**
 * Reads an ISO 8601 date-time or a bare date, and nothing looser: engines
 * disagree on anything else, e.g. `new Date('1')`. A time without an offset
 * is taken as UTC.
 */
function asDate(value: unknown): ParsedDate | undefined {
  const str = asString(value)
  if (!str) return undefined
  if (DATE_RE.test(str)) {
    if (!isRealDay(str)) return undefined
    return {
      date: new Date(`${str}T00:00:00Z`),
      day: str,
      dateOnly: true,
      midnight: true,
    }
  }
  const match = DATE_TIME_RE.exec(str)
  if (!match || !isRealDay(match[1])) return undefined
  const [, day, hours, minutes, seconds = '00', offset = 'Z'] = match
  if (+hours > 23 || +minutes > 59 || +seconds > 59) return undefined
  const normalizedOffset =
    offset.toUpperCase() === 'Z'
      ? 'Z'
      : offset.replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')
  const date = new Date(
    `${day}T${hours}:${minutes}:${seconds}${normalizedOffset}`,
  )
  if (isNaN(date.getTime())) return undefined
  return {
    date,
    day,
    dateOnly: false,
    midnight: hours === '00' && minutes === '00' && seconds === '00',
  }
}

/** The day before `day`, both `YYYY-MM-DD`. */
function dayBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return date.toISOString().slice(0, 10)
}

/**
 * The days of an all-day event, or undefined for one with times. A bare end
 * date is the last day; a midnight end is when the event is over, so the
 * day before.
 */
function getAllDay(
  start: ParsedDate | undefined,
  end: ParsedDate | undefined,
): AllDay | undefined {
  if (!start) return undefined
  if (start.dateOnly) {
    if (!end) return {start: start.day, end: start.day}
    const last = end.dateOnly ? end.day : dayBefore(end.day)
    return {start: start.day, end: last > start.day ? last : start.day}
  }
  if (start.midnight && end?.midnight && end.day > start.day) {
    return {start: start.day, end: dayBefore(end.day)}
  }
  return undefined
}

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', {timeZone: value})
    return true
  } catch {
    return false
  }
}

/** Longest link kept. */
const MAX_URL_LENGTH = 2000

/** An http(s) URL, normalised the way it'll be opened. */
export function asWebUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > MAX_URL_LENGTH) return
  const str = value.trim()
  if (!str) return undefined
  try {
    const url = new URL(str)
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.href
      : undefined
  } catch {
    return undefined
  }
}

function asToken<T extends string>(value: unknown, known: T[]): T | undefined {
  const str = asString(value)
  if (!str) return undefined
  const short = str.startsWith(TOKEN_PREFIX)
    ? str.slice(TOKEN_PREFIX.length)
    : str
  return known.find(token => token === short)
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value.slice(0, MAX_ITEMS_READ) : []
}

function getImage(media: unknown): EventImage | undefined {
  const images = asArray(media)
    .map(asObject)
    .filter((m): m is Record<string, unknown> => {
      const content = asObject(m?.content)
      return (
        !!content &&
        isValidCid(asObject(content.ref)?.$link) &&
        (asString(content.mimeType)?.startsWith('image/') ?? false)
      )
    })
  // The banner, falling back to the thumbnail or the first image.
  const image =
    images.find(m => m.role === 'banner') ??
    images.find(m => m.role === 'thumbnail') ??
    images[0]
  if (!image) return undefined

  const cid = asObject(asObject(image.content)?.ref)?.$link as string
  const ratio = asObject(image.aspect_ratio)
  const width = Number(ratio?.width)
  const height = Number(ratio?.height)
  const aspectRatio = width / height
  return {
    cid,
    alt: asString(image.alt, MAX_DESCRIPTION_LENGTH),
    aspectRatio:
      width > 0 && height > 0 && Number.isFinite(aspectRatio) && aspectRatio > 0
        ? aspectRatio
        : undefined,
    isBanner: image.role === 'banner',
  }
}

export function parseEvent(value: unknown): ParsedEvent | undefined {
  const record = asObject(value)
  const name = asString(record?.name, MAX_NAME_LENGTH)
  if (!record || !name) return undefined

  const start = asDate(record.startsAt)
  const end = asDate(record.endsAt)
  const allDay = getAllDay(start, end)
  const startsAt = start?.date
  /*
   * A bare date says nothing about where it is, so it starts and ends at
   * midnight UTC. The phase and the text of all-day events go by `allDay`.
   */
  let endsAt =
    allDay && start?.dateOnly
      ? new Date(new Date(`${allDay.end}T00:00:00Z`).getTime() + DAY_MS)
      : end?.date
  if (endsAt && (!startsAt || endsAt <= startsAt)) endsAt = undefined
  const timezone = asString(record.timezone)
  const mode = asToken(record.mode, MODES)

  let placeName: string | undefined
  let address: string | undefined
  const locationLinks: EventLink[] = []
  for (const item of asArray(record.locations)) {
    const location = asObject(item)
    if (!location) continue
    const locationName = asString(location.name)
    const url = asWebUrl(location.uri)
    if (url) {
      locationLinks.push({uri: url, name: locationName})
      continue
    }
    placeName ??= locationName
    if (!address && String(location.$type).endsWith('location.address')) {
      const parts = [
        location.street,
        location.locality,
        location.region,
        location.country,
      ]
        .map(part => asString(part))
        .filter((part): part is string => !!part && part !== placeName)
      if (parts.length) address = parts.join(', ')
    }
  }

  const links: EventLink[] = []
  for (const item of asArray(record.uris)) {
    const link = asObject(item)
    const uri = asWebUrl(link?.uri)
    if (uri && !links.some(l => l.uri === uri)) {
      links.push({uri, name: asString(link?.name)})
    }
  }

  // Online events say where to join in a location, or failing that a link.
  const isOnline = mode === 'virtual' || mode === 'hybrid'
  const onlineUrl = isOnline
    ? (locationLinks[0]?.uri ?? links[0]?.uri)
    : undefined
  const otherLinks = [...locationLinks, ...links].filter(
    (link, i, all) =>
      link.uri !== onlineUrl && all.findIndex(l => l.uri === link.uri) === i,
  )

  return {
    name,
    description: asString(record.description, MAX_DESCRIPTION_LENGTH),
    startsAt,
    endsAt,
    allDay,
    timezone: timezone && isValidTimeZone(timezone) ? timezone : undefined,
    mode,
    status: asToken(record.status, STATUSES),
    placeName,
    address,
    onlineUrl,
    links: otherLinks.slice(0, MAX_LINKS),
    image: getImage(record.media),
  }
}

/** A short label for where the event is, for lists and cards. */
export function getPlaceLabel(event: ParsedEvent): string | undefined {
  return event.placeName ?? event.address
}
