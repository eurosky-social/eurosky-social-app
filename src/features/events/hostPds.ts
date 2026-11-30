import {type AtIdentifierString} from '@atproto/syntax'

import {createLexClient} from '#/lib/lexClient'
import {getPublicAppviewClient} from '#/state/session/clients'
import {PLC_DIRECTORY_URL} from '#/state/session/identity-resolver'
import {com} from '#/lexicons'
import {EVENT_NSID} from './config'
import {
  createSafeFetch,
  isPublicHostname,
  SAFE_FETCH_TIMEOUT_MS,
  SafeFetchError,
  toSafeServiceUrl,
  withTimeout,
} from './safeFetch'

/*
 * Reads an event record from its host's own PDS. Only the PDS endpoint is
 * resolved, never the handle, and every request goes through `safeFetch`: the
 * DID document and the PDS are whatever the host says they are.
 */

const safeFetch = createSafeFetch()

/** The host's account or PDS can't be used: missing, malformed or unsafe. */
export class HostPdsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HostPdsError'
  }
}

type DidDocument = {
  id?: unknown
  service?: unknown
}

/**
 * Where to fetch a DID document from, or undefined for DIDs the app won't
 * resolve. did:web is limited to a bare public hostname: no port, no path,
 * nothing local.
 */
export function getSafeDidDocumentUrl(did: string): string | undefined {
  if (/^did:plc:[a-z2-7]{24}$/.test(did)) return `${PLC_DIRECTORY_URL}/${did}`
  const match = /^did:web:([a-z0-9.-]+)$/i.exec(did)
  if (!match || !isPublicHostname(match[1])) return undefined
  return `https://${match[1].toLowerCase()}/.well-known/did.json`
}

async function getDidDocument(
  did: string,
  signal?: AbortSignal,
): Promise<DidDocument> {
  const url = getSafeDidDocumentUrl(did)
  if (!url) throw new HostPdsError(`Won't resolve ${did}`)
  try {
    const res = await safeFetch(url, {
      headers: {accept: 'application/did+ld+json, application/json'},
      signal,
    })
    if (res.status === 404 || res.status === 410) {
      throw new HostPdsError(`No DID document for ${did}`)
    }
    if (!res.ok) throw new Error(`DID document for ${did}: ${res.status}`)
    return (await res.json()) as DidDocument
  } catch (e) {
    if (!did.startsWith('did:web:') || e instanceof HostPdsError) throw e
    if (e instanceof SafeFetchError || signal?.aborted) throw e
    /*
     * did:web hosts often send no CORS headers, which the browser reports as
     * a network error. The AppView resolves them server-side.
     */
    const timeout = withTimeout(signal, SAFE_FETCH_TIMEOUT_MS)
    try {
      const data = await getPublicAppviewClient().call(
        com.atproto.identity.resolveDid,
        {did: did as `did:${string}:${string}`},
        {signal: timeout.signal},
      )
      return data.didDoc
    } finally {
      timeout.cleanup()
    }
  }
}

/**
 * The `#atproto_pds` endpoint of `did`, when it is a public HTTPS URL.
 * Throws `HostPdsError` when the account can't be used.
 */
export async function resolveHostPds(
  did: string,
  signal?: AbortSignal,
): Promise<string> {
  const doc = await getDidDocument(did, signal)
  if (doc?.id !== did) throw new HostPdsError(`DID document isn't ${did}`)
  const services = Array.isArray(doc.service) ? doc.service : []
  const service = services.find(
    (s: {id?: unknown; type?: unknown}) =>
      (s?.id === '#atproto_pds' || s?.id === `${did}#atproto_pds`) &&
      s?.type === 'AtprotoPersonalDataServer',
  ) as {serviceEndpoint?: unknown} | undefined
  const pds = toSafeServiceUrl(service?.serviceEndpoint)
  if (!pds) throw new HostPdsError(`No usable PDS for ${did}`)
  return pds
}

/** Reads the event record from the PDS at `pds`. */
export function getEventRecordFromPds(
  pds: string,
  did: string,
  rkey: string,
  signal?: AbortSignal,
) {
  const client = createLexClient(
    {service: pds, fetch: safeFetch},
    // Labels mean nothing to a PDS and would tell it the app's labelers.
    {appLabelers: null},
  )
  return client.call(
    com.atproto.repo.getRecord,
    {repo: did as AtIdentifierString, collection: EVENT_NSID, rkey},
    {signal},
  )
}
