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

export type ParsedEvent = {
  name: string
  description?: string
  startsAt?: Date
  /** Only set when after `startsAt`. */
  endsAt?: Date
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

function asString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

function asDate(value: unknown): Date | undefined {
  const str = asString(value)
  if (!str) return undefined
  const date = new Date(str)
  return isNaN(date.getTime()) ? undefined : date
}

export function isValidTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', {timeZone: value})
    return true
  } catch {
    return false
  }
}

export function asWebUrl(value: unknown): string | undefined {
  const str = asString(value)
  if (!str) return undefined
  try {
    const {protocol} = new URL(str)
    return protocol === 'https:' || protocol === 'http:' ? str : undefined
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
  return Array.isArray(value) ? value : []
}

function getImage(media: unknown): EventImage | undefined {
  const images = asArray(media)
    .map(asObject)
    .filter((m): m is Record<string, unknown> => {
      const content = asObject(m?.content)
      return (
        !!content &&
        !!asString(asObject(content.ref)?.$link) &&
        (asString(content.mimeType)?.startsWith('image/') ?? false)
      )
    })
  // The banner, falling back to the thumbnail or the first image.
  const image =
    images.find(m => m.role === 'banner') ??
    images.find(m => m.role === 'thumbnail') ??
    images[0]
  if (!image) return undefined

  const cid = asString(asObject(asObject(image.content)?.ref)?.$link)!
  const ratio = asObject(image.aspect_ratio)
  const width = Number(ratio?.width)
  const height = Number(ratio?.height)
  return {
    cid,
    alt: asString(image.alt),
    aspectRatio: width > 0 && height > 0 ? width / height : undefined,
    isBanner: image.role === 'banner',
  }
}

export function parseEvent(value: unknown): ParsedEvent | undefined {
  const record = asObject(value)
  const name = asString(record?.name)
  if (!record || !name) return undefined

  const startsAt = asDate(record.startsAt)
  let endsAt = asDate(record.endsAt)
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
        .map(asString)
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
    description: asString(record.description),
    startsAt,
    endsAt,
    timezone: timezone && isValidTimeZone(timezone) ? timezone : undefined,
    mode,
    status: asToken(record.status, STATUSES),
    placeName,
    address,
    onlineUrl,
    links: otherLinks,
    image: getImage(record.media),
  }
}

/** A short label for where the event is, for lists and cards. */
export function getPlaceLabel(event: ParsedEvent): string | undefined {
  return event.placeName ?? event.address
}
