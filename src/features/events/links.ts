import {isInvalidHandle} from '#/lib/strings/handles'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {BRAND} from '#/config/brand'
import {getImageCdn} from '#/features/imageCdn/config'
import {EVENT_NSID} from './config'

export type EventRef = {
  /** Handle or DID of the host, as it appears in the link. */
  actor: string
  rkey: string
  /** Whether the link is to our own site rather than another events app. */
  isBrandLink?: boolean
}

const RKEY_RE = /^[a-zA-Z0-9._:~-]{1,512}$/

/** Hosts that show an event at `/p/<actor>/e/<rkey>`. */
const ATMO_HOSTS = ['atmo.rsvp', 'events.atmosphere.tickets']
/** Hosts that show an event at `/<actor>/<rkey>`. */
const SMOKE_SIGNAL_HOSTS = ['smokesignal.events']

/**
 * Reads the event a web link points to: our own event pages
 * (`https://<brand host>/events/<actor>/<rkey>`, the same path Oso uses), and
 * those of the other apps that show `community.lexicon.calendar.event`
 * records. Returns undefined for anything else.
 */
export function parseEventUrl(url: string): EventRef | undefined {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return undefined
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '')
  let parts: string[]
  try {
    parts = parsed.pathname.split('/').filter(Boolean).map(decodeURIComponent)
  } catch {
    return undefined
  }

  let ref: EventRef | undefined
  if (BRAND.web.hosts.includes(host)) {
    if (parts.length === 3 && parts[0] === 'events') {
      ref = {actor: parts[1], rkey: parts[2], isBrandLink: true}
    }
  } else if (ATMO_HOSTS.includes(host)) {
    if (parts.length >= 4 && parts[0] === 'p' && parts[2] === 'e') {
      ref = {actor: parts[1], rkey: parts[3]}
    }
  } else if (SMOKE_SIGNAL_HOSTS.includes(host)) {
    if (parts.length === 2) ref = {actor: parts[0], rkey: parts[1]}
  }

  if (!ref || !RKEY_RE.test(ref.rkey)) return undefined
  // A DID or something shaped like a handle; rules out paths like /p/about.
  if (!ref.actor.startsWith('did:') && !ref.actor.includes('.')) return
  return ref
}

/** AT-URI of the event with this host DID and record key. */
export function makeEventUri(did: string, rkey: string) {
  return `at://${did}/${EVENT_NSID}/${rkey}`
}

/** Path of the event's page in the app, with the handle when known. */
export function makeEventLink(
  event: {did: string; rkey: string},
  handle?: string,
) {
  const actor = handle && !isInvalidHandle(handle) ? handle : event.did
  return `/events/${actor}/${event.rkey}`
}

/** The event's page on our own site, to share. */
export function getEventShareUrl(
  event: {did: string; rkey: string},
  handle?: string,
) {
  return toShareUrl(makeEventLink(event, handle))
}

/**
 * An image blob of the host's, through the image CDN. Blobs live on the host's
 * PDS; the CDN fetches them from there and serves resized JPEGs.
 */
export function getEventImageUrl(
  did: string,
  cid: string,
  preset: 'feed_thumbnail' | 'feed_fullsize' = 'feed_fullsize',
) {
  return `${getImageCdn()}/img/${preset}/plain/${did}/${cid}@jpeg`
}
