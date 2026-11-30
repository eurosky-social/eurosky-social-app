import {
  AtUri,
  isValidDid,
  isValidHandle,
  isValidRecordKey,
} from '@atproto/syntax'

import {isInvalidHandle} from '#/lib/strings/handles'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {BRAND} from '#/config/brand'
import {getImageCdn} from '#/features/imageCdn/config'
import {EVENT_NSID} from './config'
import {isValidCid} from './record'

export type EventRef = {
  /** Handle or DID of the host, as it appears in the link. */
  actor: string
  rkey: string
  /** Whether the link is to our own site rather than another events app. */
  isBrandLink?: boolean
}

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

  if (!ref) return undefined
  const valid = toEventRef(ref.actor, ref.rkey)
  return valid && {...valid, ...(ref.isBrandLink && {isBrandLink: true})}
}

/** DID methods whose documents the app can resolve. */
const DID_METHODS = ['did:plc:', 'did:web:']

/**
 * Whether `actor` can name an event's host: a handle, or a did:plc or did:web
 * DID that also forms a valid AT-URI. Some DIDs pass `isValidDid` but not the
 * AT-URI parser, e.g. `did:web:1.2.3.4%3A80`.
 */
export function isValidEventActor(actor: string): boolean {
  if (isValidHandle(actor)) return true
  return (
    isValidDid(actor) &&
    DID_METHODS.some(method => actor.startsWith(method)) &&
    parseEventUri(makeEventUri(actor, 'self'))?.did === actor
  )
}

/**
 * An event reference from an untrusted actor and record key, e.g. from a link
 * or a route, or undefined when either can't be part of an AT-URI. `.` and
 * `..` are not record keys, and would change the path they're put in.
 */
export function toEventRef(actor: string, rkey: string): EventRef | undefined {
  if (!isValidRecordKey(rkey) || !isValidEventActor(actor)) return undefined
  return {actor, rkey}
}

/**
 * An event reference from the `name` and `rkey` params of an event route. The
 * router leaves them percent-encoded, as in `/events/did%3Aplc%3Aabc/3kxyz`.
 * Anything that doesn't decode, or decodes to something invalid (an encoded
 * `/`, say), is undefined.
 */
export function toEventRefFromRoute(
  name: string,
  rkey: string,
): EventRef | undefined {
  try {
    return toEventRef(decodeURIComponent(name), decodeURIComponent(rkey))
  } catch {
    return undefined
  }
}

/**
 * The host DID and record key of an event's AT-URI, or undefined when it
 * isn't one. Never throws, so it is safe to call while rendering.
 */
export function parseEventUri(
  uri: string,
): {did: string; rkey: string} | undefined {
  try {
    const parsed = new AtUri(uri)
    const did = parsed.host
    const rkey = parsed.rkey
    if (
      !did.startsWith('did:') ||
      parsed.collection !== EVENT_NSID ||
      !isValidRecordKey(rkey) ||
      parsed.toString() !== `at://${did}/${EVENT_NSID}/${rkey}`
    ) {
      return undefined
    }
    return {did, rkey}
  } catch {
    return undefined
  }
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
 * PDS; the CDN fetches them from there and serves resized JPEGs. Undefined
 * unless `did` and `cid` are valid, so neither can change the URL's path.
 */
export function getEventImageUrl(
  did: string,
  cid: string,
  preset: 'feed_thumbnail' | 'feed_fullsize' = 'feed_fullsize',
): string | undefined {
  if (!isValidCid(cid) || !isValidEventActor(did) || !did.startsWith('did:')) {
    return undefined
  }
  return `${getImageCdn()}/img/${preset}/plain/${did}/${cid}@jpeg`
}
