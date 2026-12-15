/**
 * Tile blob CDN (Bunny.net Edge Scripting).
 *
 * Serves the resources of DASL web tiles (https://dasl.ing/, see
 * ../../../src/features/tiles/) from the edge instead of from each author's
 * PDS. `GET /blob/<did>/<cid>` resolves the DID to its PDS, passes
 * `com.atproto.sync.getBlob` through, and keeps the body in the edge cache
 * through the Cache API (`caches`): Bunny's pull zones do not cache what a
 * standalone script answers and rewrite its Cache-Control to `no-cache`, so
 * the script stores and serves its own entries, and says which happened in
 * `X-Tile-Cache`. A CID names its bytes for good, so a cached blob never
 * changes, and playing a tile costs its author's PDS about one fetch per
 * resource per edge location, and a short question now and then, rather than
 * a fetch per viewer. The app points EXPO_PUBLIC_TILES_BLOB_URL at this host
 * (src/features/tiles/manifest.ts).
 *
 * What a CID cannot say is whether its blob should still be served. So:
 *
 * - A cached blob is answered for REVALIDATE_SECONDS (a day) on the edge's
 *   own word. The first request for it after that, and only a request,
 *   makes the script ask its PDS whether it still has it (a `getBlob` whose
 *   body is dropped): nothing runs on a schedule, and a blob nobody asks
 *   for is never asked about. A blob the PDS no longer has, or whose account
 *   is gone, deactivated or taken down, is removed from the cache and
 *   answered 404. What is deleted at its source is gone from here within a
 *   day, with nobody doing anything; DENY is for what cannot wait.
 * - A PDS that cannot be asked (down, rate limiting) leaves the cached copy
 *   standing, but only for STALE_SECONDS since it last vouched for it.
 * - DENY lists DIDs and CIDs that are never served, cached or not: the
 *   takedown for what must go now, or must go although its PDS keeps it.
 * - Nothing is kept for longer than CACHE_SECONDS without being asked for.
 *
 * The bytes are checked against the CID before they are cached or answered,
 * for every blob read whole (up to BUFFER_BYTES): a PDS that answers a CID
 * with something else gets a 502, and the cache never holds bytes its key
 * does not name. Larger blobs are streamed and cannot be checked that way.
 *
 * Lockdown: only GET and HEAD; the DID and CID are checked by shape; the PDS
 * is whatever the DID document names, https on a public name only; redirects
 * (the bsky.social entryway answers getBlob with one to the account's actual
 * host) are followed hop by hop under the same rule. The body streams through
 * untouched, under the inert headers the reference PDS sends (attachment, a
 * sandboxed CSP, nosniff), so nothing served here runs as a page on this
 * origin. Bodies above MAX_BLOB_BYTES are refused.
 *
 * It also answers `GET /profile/<handle or DID>/post/<rkey>` with a redirect
 * to the same path on the app (APP_URL). A tile's card links to its post
 * through this host: the mu apps open a link to the app's own host as a
 * screen of theirs, and one without tile support would open the very post
 * the card sits in, again and again. A link to this host goes to the
 * browser, which lands on the post's page, where the tile plays. The target
 * is APP_URL and nothing else, and the path is rebuilt from the two parts
 * once their shape is checked, so this is not an open redirect.
 *
 * Config (Bunny dashboard -> script -> Env Configuration), all optional:
 *   APP_URL         where post links are redirected (default
 *                   https://mu.social).
 *   ALLOWED_ORIGIN  Access-Control-Allow-Origin (default *: the blobs are
 *                   public, and the demo origins need them too).
 *   PLC_URL         the PLC directory (default https://plc.directory).
 *   MAX_BLOB_BYTES  the largest blob served (default 52428800, 50 MiB).
 *   DID_TTL         seconds to remember a DID's PDS (default 3600).
 *   CACHE_SECONDS   how long a blob nobody asks for stays in the cache
 *                   (default 2592000, 30 days).
 *   REVALIDATE_SECONDS  how long a cached blob is served before a request
 *                   for it makes the script ask its PDS again whether it
 *                   still has it (default 86400, a day: at most one question
 *                   a day per blob per region).
 *   STALE_SECONDS   how long a cached blob outlives the last time its PDS
 *                   vouched for it, while that PDS cannot be asked (default
 *                   259200, three days).
 *   DENY            DIDs and CIDs that are never served, separated by commas
 *                   or spaces: a DID for every blob of an account, a CID for
 *                   a blob in any account, `<did>/<cid>` for one blob of one
 *                   account. See "Takedown" in the README.
 *   ERROR_SECONDS   cache TTL of a "blob not found" (default 60).
 *   TEST_ORIGINS    for the local test only (services/tiles/local.test.mjs):
 *                   origins the script may fetch although they are not public
 *                   https names, exactly as written, separated by spaces.
 *                   Never set on a deployment.
 */
import * as BunnySDK from 'https://esm.sh/@bunny.net/edgescript-sdk@0.13.0'

const MAX_REDIRECTS = 5
/** Many entries would mean something is enumerating DIDs; start over then. */
const MAX_CACHED_DIDS = 5000
/** A PDS remembered this long is re-resolved when it has no such blob. */
const RETRY_AFTER_MS = 60e3

/**
 * Bump to drop every cached blob. v3: what is cached has been checked against
 * its CID, which nothing stored before was.
 */
const CACHE_NAME = 'tile-blobs:v3'

/** Bodies up to this size are stored whole; larger ones are streamed in. */
const BUFFER_BYTES = 8 * 1024 * 1024

/*
 * Why the cache is not working, when it is not: reported in
 * `X-Tile-Cache-Info` so a deployment can be diagnosed from outside.
 */
let cacheTrouble = ''

function trouble(where: string, e: unknown) {
  cacheTrouble = `${where}: ${e instanceof Error ? e.message : String(e)}`
    .replace(/[^\x20-\x7e]/g, ' ')
    .slice(0, 200)
}

/*
 * The edge cache, where there is one (Bunny, and Deno locally). Entries stay
 * in the region that wrote them. Any failure reads as "no cache".
 */
async function openCache(): Promise<Cache | null> {
  if (typeof caches === 'undefined') {
    cacheTrouble = 'no caches global'
    return null
  }
  try {
    return await caches.open(CACHE_NAME)
  } catch (e) {
    trouble('open', e)
    return null
  }
}

/** Lets a cache write outlive the response where the runtime allows it. */
function background(work: Promise<unknown>) {
  const bunny = (
    globalThis as {Bunny?: {v1?: {waitUntil?: (p: Promise<unknown>) => void}}}
  ).Bunny
  if (typeof bunny?.v1?.waitUntil === 'function') bunny.v1.waitUntil(work)
}

/**
 * What goes in the cache: the answer, under a plain lifetime header, with
 * the time it was fetched, which is the first time its PDS vouched for it.
 */
function storable(body: BodyInit, headers: Headers): Response {
  const stored = new Headers(headers)
  const seconds = envNumber('CACHE_SECONDS', 2592000)
  stored.set('Cache-Control', `public, max-age=${seconds}, s-maxage=${seconds}`)
  stored.set('X-Tile-Stored', String(Date.now()))
  stored.delete('X-Tile-Cache')
  // The cache drops Content-Length; keep the size where it survives.
  const size = stored.get('Content-Length')
  if (size) stored.set('X-Tile-Length', size)
  return new Response(body, {status: 200, headers: stored})
}

const DID_PLC = /^did:plc:[a-z2-7]{24}$/
const DID_WEB = /^did:web:[a-z0-9][a-z0-9.%:_-]*$/
/** A CIDv1 in base32, the only form `$link` and blob refs carry. */
const CID = /^b[a-z2-7]{20,}$/
/** A handle, or a DID, as the app writes either in a post's address. */
const PROFILE = /^(?:did:[a-z]+:[A-Za-z0-9._:%-]{1,256}|[A-Za-z0-9.-]{1,253})$/
/** A record key. */
const RKEY = /^[A-Za-z0-9._:~-]{1,512}$/

function env(name: string): string | undefined {
  return Deno.env.get(name) || undefined
}

function envNumber(name: string, fallback: number): number {
  const value = Number(env(name))
  return Number.isFinite(value) && value > 0 ? value : fallback
}

/**
 * The lifetime viewers are told: an hour, or the revalidation window where
 * that is shorter. Short, so that a browser does not go on showing for a day
 * what the edge has dropped; a viewer that asks again gets a 304.
 */
function viewerCacheControl(): string {
  const seconds = Math.min(3600, envNumber('REVALIDATE_SECONDS', 86400))
  return `public, max-age=${seconds}`
}

/** Whether DENY names this blob: by its account, by its CID, or by both. */
function isDenied(did: string, cid: string): boolean {
  const list = (env('DENY') || '').split(/[\s,]+/).filter(Boolean)
  return (
    list.includes(did) || list.includes(cid) || list.includes(`${did}/${cid}`)
  )
}

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567'

/** An unsigned varint at `offset`: its value and where the next byte is. */
function readVarint(
  bytes: number[],
  offset: number,
): [value: number, next: number] | null {
  let value = 0
  for (let i = 0; i < 4; i++) {
    const byte = bytes[offset + i]
    if (byte === undefined) return null
    value |= (byte & 0x7f) << (7 * i)
    if (!(byte & 0x80)) return [value, offset + i + 1]
  }
  return null
}

/**
 * The SHA-256 digest a CID carries: a CIDv1 in base32 with a sha2-256
 * multihash, which is what every blob of a repo has. Null for any other CID.
 */
function cidSha256(cid: string): Uint8Array | null {
  const bytes: number[] = []
  let bits = 0
  let value = 0
  for (const char of cid.slice(1)) {
    const index = BASE32.indexOf(char)
    if (index < 0) return null
    value = ((value << 5) | index) & 0x1fff
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((value >>> bits) & 0xff)
    }
  }
  const version = readVarint(bytes, 0)
  if (!version || version[0] !== 1) return null
  const codec = readVarint(bytes, version[1])
  if (!codec) return null
  const hash = readVarint(bytes, codec[1])
  if (!hash || hash[0] !== 0x12) return null
  const length = readVarint(bytes, hash[1])
  if (!length || length[0] !== 32) return null
  const digest = bytes.slice(length[1])
  return digest.length === 32 ? Uint8Array.from(digest) : null
}

/** Whether some bytes hash to a digest. */
async function hasDigest(
  bytes: ArrayBuffer,
  digest: Uint8Array,
): Promise<boolean> {
  const got = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return got.length === digest.length && got.every((b, i) => b === digest[i])
}

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') || '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Access-Control-Max-Age': '86400',
  }
}

/**
 * Where a post's link on this host leads: the same path on the app, or
 * nothing when the path is not a post's.
 */
function postRedirect(pathname: string): Response | undefined {
  const match = /^\/profile\/([^/]+)\/post\/([^/]+)\/?$/.exec(pathname)
  if (!match) return undefined
  let name: string
  let rkey: string
  try {
    name = decodeURIComponent(match[1])
    rkey = decodeURIComponent(match[2])
  } catch {
    return error(400, 'Bad post address')
  }
  if (!PROFILE.test(name) || !RKEY.test(rkey)) {
    return error(400, 'Bad post address')
  }
  let app: URL
  try {
    app = new URL(env('APP_URL') || 'https://mu.social')
  } catch {
    return error(500, 'Bad APP_URL')
  }
  // A DID keeps its colons: they are fine in a path, and stay readable.
  const part = (value: string) =>
    encodeURIComponent(value).replace(/%3A/gi, ':')
  const location = `${app.origin}/profile/${part(name)}/post/${part(rkey)}`
  return new Response(null, {
    status: 302,
    headers: {Location: location, 'Cache-Control': 'no-store'},
  })
}

/** An error answer; cached only when asked, as a missing blob may appear. */
function error(status: number, message: string, cacheSeconds = 0): Response {
  return new Response(JSON.stringify({error: message}), {
    status,
    headers: {
      ...corsHeaders(),
      'Content-Type': 'application/json',
      'Cache-Control':
        cacheSeconds > 0 ? `public, max-age=${cacheSeconds}` : 'no-store',
    },
  })
}

/**
 * Whether the proxy may fetch this: https, on a public name. Addresses and
 * local names are refused, since the host comes from a DID document anyone
 * can write.
 */
function isPublicHttpsUrl(url: URL): boolean {
  // The local test's stand-ins for the PLC directory and a PDS.
  const test = env('TEST_ORIGINS')
  if (test && test.split(/\s+/).includes(url.origin)) return true
  if (url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  if (!host.includes('.')) return false
  if (/^[\d.]+$/.test(host) || host.includes(':')) return false
  return !/\.(local|localhost|internal|home|lan)$/.test(host)
}

/** Where a DID's document lives: the PLC directory, or the did:web host. */
function didDocumentUrl(did: string): URL | null {
  if (DID_PLC.test(did)) {
    return new URL(`/${did}`, env('PLC_URL') || 'https://plc.directory')
  }
  if (DID_WEB.test(did)) {
    try {
      const [host, ...path] = did.slice('did:web:'.length).split(':')
      const url = new URL(`https://${decodeURIComponent(host)}/`)
      url.pathname = path.length
        ? `/${path.map(decodeURIComponent).join('/')}/did.json`
        : '/.well-known/did.json'
      return url
    } catch {
      return null
    }
  }
  return null
}

type Resolved = {pds: string; at: number}
const didCache = new Map<string, Resolved>()

/**
 * The PDS a DID document names, remembered for DID_TTL seconds. `none` when
 * the DID has no document (never had one, or it is tombstoned) or its
 * document names no usable PDS; `unreachable` when the document could not be
 * asked for, which says nothing about the DID.
 */
async function resolvePds(
  did: string,
  fresh = false,
): Promise<Resolved | 'none' | 'unreachable'> {
  const ttlMs = envNumber('DID_TTL', 3600) * 1000
  const cached = didCache.get(did)
  if (cached && !fresh && Date.now() - cached.at < ttlMs) return cached

  const docUrl = didDocumentUrl(did)
  if (!docUrl || !isPublicHttpsUrl(docUrl)) return 'none'
  let doc: {service?: unknown} | undefined
  try {
    const res = await fetch(docUrl.toString(), {
      headers: {Accept: 'application/did+ld+json, application/json'},
    })
    if (!res.ok) {
      await res.body?.cancel()
      if (res.status === 429 || res.status >= 500) return 'unreachable'
      didCache.delete(did)
      return 'none'
    }
    doc = await res.json()
  } catch {
    return 'unreachable'
  }

  const services = Array.isArray(doc?.service) ? doc.service : []
  const service = services.find(
    (s: unknown) =>
      typeof s === 'object' &&
      s !== null &&
      (s as {type?: unknown}).type === 'AtprotoPersonalDataServer' &&
      String((s as {id?: unknown}).id).endsWith('#atproto_pds'),
  ) as {serviceEndpoint?: unknown} | undefined
  if (typeof service?.serviceEndpoint !== 'string') return 'none'
  let endpoint: URL
  try {
    endpoint = new URL(service.serviceEndpoint)
  } catch {
    return 'none'
  }
  if (!isPublicHttpsUrl(endpoint)) return 'none'

  if (didCache.size >= MAX_CACHED_DIDS) didCache.clear()
  const resolved = {pds: endpoint.origin, at: Date.now()}
  didCache.set(did, resolved)
  return resolved
}

/**
 * `getBlob` on the PDS, following redirects one hop at a time so that none
 * can lead off https or onto a private host. Null means a redirect was
 * refused or ran out of hops.
 */
async function fetchBlob(
  pds: string,
  did: string,
  cid: string,
): Promise<Response | null> {
  let current = new URL('/xrpc/com.atproto.sync.getBlob', pds)
  current.searchParams.set('did', did)
  current.searchParams.set('cid', cid)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpsUrl(current)) return null
    const res = await fetch(current.toString(), {
      redirect: 'manual',
      headers: {
        Accept: '*/*',
        // Uncompressed, so the upstream Content-Length is the body's.
        'Accept-Encoding': 'identity',
        'User-Agent': 'mu-tiles-blobs/1.0',
      },
    })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      await res.body?.cancel()
      if (!location) return null
      current = new URL(location, current)
      continue
    }
    return res
  }
  return null
}

/** What a blob's PDS says of it. */
type Asked =
  | {kind: 'ok'; res: Response}
  /** The PDS has no such blob, or the account is gone: nothing to serve. */
  | {kind: 'gone'; message: string}
  /** Nobody could be asked: says nothing about the blob. */
  | {kind: 'error'; status: number; message: string}

/**
 * Asks a blob's PDS for it. A PDS remembered for a while that has no such
 * blob may no longer be the account's: the DID is resolved afresh and, if
 * that names another host, that one is asked.
 */
async function askPds(did: string, cid: string): Promise<Asked> {
  const resolved = await resolvePds(did)
  if (resolved === 'unreachable') {
    return {kind: 'error', status: 502, message: 'DID document unreachable'}
  }
  if (resolved === 'none') return {kind: 'gone', message: 'DID has no PDS'}
  let upstream: Response | null
  try {
    upstream = await fetchBlob(resolved.pds, did, cid)
    if (
      upstream &&
      !upstream.ok &&
      upstream.status < 500 &&
      upstream.status !== 429 &&
      Date.now() - resolved.at > RETRY_AFTER_MS
    ) {
      const again = await resolvePds(did, true)
      if (typeof again === 'object' && again.pds !== resolved.pds) {
        await upstream.body?.cancel()
        upstream = await fetchBlob(again.pds, did, cid)
      }
    }
  } catch {
    return {kind: 'error', status: 502, message: 'PDS unreachable'}
  }
  if (!upstream) {
    return {kind: 'error', status: 502, message: 'Bad redirect from PDS'}
  }
  if (upstream.ok) return {kind: 'ok', res: upstream}
  await upstream.body?.cancel()
  if (upstream.status === 429) {
    return {kind: 'error', status: 503, message: 'PDS rate limited'}
  }
  if (upstream.status >= 500) {
    return {kind: 'error', status: 502, message: 'PDS error'}
  }
  // The reference PDS answers 400: "Blob not found", or the account is
  // deactivated or taken down.
  return {kind: 'gone', message: 'Blob not found'}
}

/*
 * When a cached blob's PDS last vouched for it: in memory for this isolate,
 * and in a small entry of the cache beside the blob's own, so that a new
 * isolate does not start by asking for everything again.
 */
const vouchedAt = new Map<string, number>()
const MAX_VOUCHED = 20000

async function lastVouched(
  cache: Cache,
  key: string,
  stored: number,
): Promise<number> {
  const known = vouchedAt.get(key)
  if (known) return Math.max(known, stored)
  try {
    const mark = await cache.match(`${key}/vouched`)
    const at = Number(mark?.headers.get('X-Tile-Vouched')) || 0
    await mark?.body?.cancel()
    return Math.max(at, stored)
  } catch {
    return stored
  }
}

function noteVouched(cache: Cache, key: string, at: number) {
  if (vouchedAt.size >= MAX_VOUCHED) vouchedAt.clear()
  vouchedAt.set(key, at)
  const seconds = envNumber('CACHE_SECONDS', 2592000)
  background(
    cache
      .put(
        `${key}/vouched`,
        new Response('', {
          headers: {
            'X-Tile-Vouched': String(at),
            'Cache-Control': `public, max-age=${seconds}, s-maxage=${seconds}`,
          },
        }),
      )
      .catch(e => trouble('put (vouched)', e)),
  )
}

/** Drops a blob from the cache, with the note of when it was vouched for. */
async function forget(cache: Cache, key: string) {
  vouchedAt.delete(key)
  try {
    await cache.delete(key)
    await cache.delete(`${key}/vouched`)
  } catch (e) {
    trouble('delete', e)
  }
}

/** One question to the PDS per blob at a time, whoever is waiting on it. */
const asking = new Map<string, Promise<Exclude<Asked, {kind: 'ok'}> | 'ok'>>()

/** Whether a blob's PDS still has it; the body, if any, is dropped. */
function stillThere(
  key: string,
  did: string,
  cid: string,
): Promise<Exclude<Asked, {kind: 'ok'}> | 'ok'> {
  let pending = asking.get(key)
  if (!pending) {
    pending = askPds(did, cid)
      .then(async asked => {
        if (asked.kind !== 'ok') return asked
        await asked.res.body?.cancel()
        return 'ok' as const
      })
      .finally(() => asking.delete(key))
    asking.set(key, pending)
  }
  return pending
}

/** Whether a request already holds this blob (`If-None-Match`). */
function hasCopy(req: Request, cid: string): boolean {
  const header = req.headers.get('if-none-match')
  if (!header) return false
  return header
    .split(',')
    .map(tag => tag.trim().replace(/^W\//, ''))
    .some(tag => tag === '*' || tag === `"${cid}"`)
}

/** Passes bytes through, failing the stream past the limit. */
function limitBytes(
  body: ReadableStream<Uint8Array>,
  max: number,
): ReadableStream<Uint8Array> {
  let seen = 0
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        seen += chunk.byteLength
        if (seen > max) {
          controller.error(new Error('Blob too large'))
          return
        }
        controller.enqueue(chunk)
      },
    }),
  )
}

BunnySDK.net.http.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {status: 204, headers: corsHeaders()})
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return error(405, 'Method not allowed')
  }

  const {pathname} = new URL(req.url)
  const redirect = postRedirect(pathname)
  if (redirect) return redirect

  const match = /^\/blob\/([^/]+)\/([^/]+)$/.exec(pathname)
  if (!match) return error(404, 'Not found')
  let did: string
  let cid: string
  try {
    did = decodeURIComponent(match[1])
    cid = decodeURIComponent(match[2])
  } catch {
    return error(400, 'Bad DID or CID')
  }
  if (!DID_PLC.test(did) && !DID_WEB.test(did)) return error(400, 'Bad DID')
  if (!CID.test(cid)) return error(400, 'Bad CID')
  // Every blob of a repo is named by a SHA-256, which is what gets checked.
  const digest = cidSha256(cid)
  if (!digest) return error(400, 'Unsupported CID')

  // One key per blob, on the request's own origin, whatever its query.
  const cacheKey = `${new URL(req.url).origin}/blob/${did}/${cid}`
  const cache = await openCache()
  const errorSeconds = envNumber('ERROR_SECONDS', 60)

  // Denied: never served, and not kept either.
  if (isDenied(did, cid)) {
    if (cache) background(forget(cache, cacheKey))
    return error(451, 'Unavailable')
  }

  if (cache) {
    let hit: Response | undefined
    try {
      hit = await cache.match(cacheKey)
    } catch (e) {
      trouble('match', e)
    }
    if (hit) {
      /*
       * The edge's copy is good for REVALIDATE_SECONDS since its PDS last
       * vouched for it. Past that the PDS is asked: a blob it no longer has
       * is dropped; one it cannot be asked about stays for STALE_SECONDS.
       */
      const now = Date.now()
      const stored = Number(hit.headers.get('X-Tile-Stored')) || 0
      const vouched = await lastVouched(cache, cacheKey, stored)
      let state = 'HIT'
      if (now - vouched > envNumber('REVALIDATE_SECONDS', 86400) * 1000) {
        const asked = await stillThere(cacheKey, did, cid)
        if (asked === 'ok') {
          noteVouched(cache, cacheKey, now)
          state = 'REVALIDATED'
        } else if (asked.kind === 'gone') {
          await hit.body?.cancel()
          await forget(cache, cacheKey)
          return error(404, asked.message, errorSeconds)
        } else if (now - vouched > envNumber('STALE_SECONDS', 259200) * 1000) {
          await hit.body?.cancel()
          return error(asked.status, asked.message)
        } else {
          state = 'STALE'
        }
      }
      const headers = new Headers(hit.headers)
      headers.set('X-Tile-Cache', state)
      headers.set('Cache-Control', viewerCacheControl())
      headers.delete('X-Tile-Stored')
      const size = Number(headers.get('X-Tile-Length'))
      headers.delete('X-Tile-Length')
      const sized = Number.isInteger(size) && size >= 0
      if (hasCopy(req, cid)) {
        await hit.body?.cancel()
        return new Response(null, {status: 304, headers})
      }
      if (sized) headers.set('Content-Length', String(size))
      if (req.method === 'HEAD') {
        await hit.body?.cancel()
        return new Response(null, {status: 200, headers})
      }
      // A modest body is answered whole, so the length goes out with it.
      const whole = sized && size <= BUFFER_BYTES
      return new Response(whole ? await hit.arrayBuffer() : hit.body, {
        status: 200,
        headers,
      })
    }
  }

  const asked = await askPds(did, cid)
  if (asked.kind === 'gone') return error(404, asked.message, errorSeconds)
  if (asked.kind === 'error') return error(asked.status, asked.message)
  const upstream = asked.res

  const max = envNumber('MAX_BLOB_BYTES', 50 * 1024 * 1024)
  const encoded = upstream.headers.has('content-encoding')
  const length = Number(upstream.headers.get('content-length'))
  const hasLength = !encoded && Number.isInteger(length) && length >= 0
  if (hasLength && length > max) {
    await upstream.body?.cancel()
    return error(413, 'Blob too large', errorSeconds)
  }

  const headers = new Headers({
    ...corsHeaders(),
    'Content-Type':
      upstream.headers.get('content-type') || 'application/octet-stream',
    'Content-Disposition': `attachment; filename="${cid}"`,
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': viewerCacheControl(),
    ETag: `"${cid}"`,
    'X-Tile-Cache': 'MISS',
    'Access-Control-Expose-Headers': 'X-Tile-Cache, X-Tile-Cache-Info',
  })
  if (cacheTrouble) headers.set('X-Tile-Cache-Info', cacheTrouble)
  if (hasLength) headers.set('Content-Length', String(length))

  if (req.method === 'HEAD' || !upstream.body) {
    await upstream.body?.cancel()
    return new Response(null, {status: 200, headers})
  }
  const body = limitBytes(upstream.body, max)

  // A body of known, modest size is read whole, checked against its CID and
  // stored before answering, so the next request is a hit; the cost is a few
  // milliseconds, once.
  if (hasLength && length <= BUFFER_BYTES) {
    let bytes: ArrayBuffer
    try {
      bytes = await new Response(body).arrayBuffer()
    } catch {
      return error(502, 'PDS stream failed')
    }
    // Not the bytes the CID names: answered to nobody, and never cached.
    if (!(await hasDigest(bytes, digest))) {
      return error(502, 'Blob does not match its CID', errorSeconds)
    }
    if (cache) {
      try {
        await cache.put(cacheKey, storable(bytes, headers))
        cacheTrouble = ''
      } catch (e) {
        trouble('put', e)
        headers.set('X-Tile-Cache-Info', cacheTrouble)
      }
    }
    return new Response(bytes, {status: 200, headers})
  }
  if (!cache) return new Response(body, {status: 200, headers})

  // Anything larger streams: one copy to the viewer, one to the cache. A
  // body past the limit fails both, so nothing truncated is ever stored. It
  // is not checked against its CID: that would take reading it whole.
  const [toViewer, toCache] = body.tee()
  background(
    cache.put(cacheKey, storable(toCache, headers)).then(
      () => {
        cacheTrouble = ''
      },
      e => trouble('put (stream)', e),
    ),
  )
  return new Response(toViewer, {status: 200, headers})
})
