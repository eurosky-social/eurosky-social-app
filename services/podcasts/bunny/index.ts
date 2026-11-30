/**
 * Podcast feed proxy (Bunny.net Edge Scripting).
 *
 * First-party passthrough for the podcast player (see
 * ../../../src/features/podcasts/). Podcast feeds mostly send no
 * Access-Control-Allow-Origin header, so a web build cannot read them from the
 * browser; this service refetches a feed server-side and re-serves it with
 * CORS headers. The app points EXPO_PUBLIC_PODCAST_PROXY_URL at this host and
 * appends `?url=<feed>` itself (see src/features/podcasts/config.ts).
 *
 * Unlike the newsroom proxy (../../rss), this one cannot work from a list of
 * hosts: a listener may add any show, and podcast feeds live on thousands of
 * hosts. What keeps it from being an open proxy is what it will fetch and
 * what it will hand back:
 *
 *  - only GET, only http(s), only public host names on the usual ports (no IP
 *    literals, no local names), with redirects followed by hand so a hop
 *    cannot leave those rules;
 *  - only bodies that are RSS. A web page, JSON or a file is refused, so the
 *    service is no use for reading arbitrary sites;
 *  - a size ceiling, and long feeds cut to their newest episodes, which is
 *    also what makes large shows quick to open on a phone.
 *
 * Audio and artwork never pass through here: the player loads them from the
 * publisher. Responses are cached at the edge, so many listeners of one show
 * cost roughly one upstream fetch per interval, and the publisher sees this
 * service rather than each listener when a feed is read.
 *
 * Search: with `?search=<words>` instead of `?url=`, the service asks a
 * podcast directory and returns the matching shows as
 * `{source, shows: [{feedUrl, title, author, imageUrl, language}]}`. The
 * directory is Podcast Index (podcastindex.org, about 4.7 million feeds) when
 * its key and secret are set below, and fyyd.de (small, no key) when they are
 * not. Either way the directory sees this service and the words searched for,
 * not the listener.
 *
 * Episode comments: a POST with `?anchor` and a JSON body `{feedUrl, id}`
 * makes sure the episode has the post its comments reply to, written by the
 * anchor account, and answers `{uri, cid}` (see "Episode anchors" below).
 *
 * Config (Bunny dashboard -> script -> Env Configuration), all optional:
 *   ANCHOR_IDENTIFIER     handle or DID of the account that writes episode
 *                         posts. Without it and the password, no comments.
 *   ANCHOR_APP_PASSWORD   an app password for it. Set as a secret.
 *   ANCHOR_PDS_URL        that account's PDS (default https://eurosky.social).
 *   PUBLIC_APP_URL        where episode pages are (default https://mu.social).
 *   PODCAST_INDEX_KEY     Podcast Index API key (api.podcastindex.org).
 *   PODCAST_INDEX_SECRET  its secret. Set both as secrets, never in the app.
 *   ALLOWED_ORIGIN  Access-Control-Allow-Origin (default *).
 *   CACHE_SECONDS   edge cache TTL for feeds (default 900).
 *   MAX_ITEMS       episodes kept per feed, newest first (default 150).
 *   MAX_BYTES       largest upstream feed accepted (default 16777216).
 */
import * as BunnySDK from 'https://esm.sh/@bunny.net/edgescript-sdk@0.11.2'

const MAX_REDIRECTS = 5
const SEARCH_COUNT = 25
const PODCAST_INDEX_URL = 'https://api.podcastindex.org/api/1.0/search/byterm'
const PODCAST_INDEX_FEED_URL =
  'https://api.podcastindex.org/api/1.0/podcasts/byfeedurl'
const FYYD_URL = 'https://api.fyyd.de/0.2/search/podcast'
const USER_AGENT = 'mu-podcasts/1.0 (+https://mu.social)'

type DirectoryShow = {
  feedUrl: string
  title: string
  author?: string
  imageUrl?: string
  language?: string
}

function env(name: string): string | undefined {
  return Deno.env.get(name) || undefined
}

function baseHeaders(): Record<string, string> {
  const cacheSeconds = Number(env('CACHE_SECONDS') || '900')
  return {
    'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Content-Type',
    'Cache-Control': `public, max-age=300, s-maxage=${cacheSeconds}`,
  }
}

/** Public web hosts only: no IP literals, no local or single-label names, no odd ports. */
function isPublicTarget(target: URL): boolean {
  if (target.protocol !== 'https:' && target.protocol !== 'http:') return false
  if (target.port && target.port !== '80' && target.port !== '443') return false
  if (target.username || target.password) return false
  const host = target.hostname.toLowerCase()
  if (!host.includes('.') || host.includes(':')) return false
  if (/^[\d.]+$/.test(host)) return false
  return !/(^|\.)(localhost|local|internal|lan|home|corp|test|invalid)$/.test(
    host,
  )
}

/** True for RSS, false for a web page, JSON or anything else. */
function looksLikeFeed(text: string): boolean {
  const head = text.slice(0, 4096).replace(/^﻿/, '').trimStart()
  return /^<(\?xml|rss|!--)/i.test(head) && /<rss[\s>]/i.test(head)
}

/**
 * Keep the newest `max` items. Long-running shows publish every episode they
 * ever made, megabytes of it, and the app shows only the newest.
 */
function trimFeed(xml: string, max: number): string {
  const re = /<\/item>/gi
  let count = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(xml))) {
    if (++count === max) {
      const end = match.index + match[0].length
      if (!/<item[\s>]/i.test(xml.slice(end))) return xml
      return xml.slice(0, end) + '\n</channel>\n</rss>\n'
    }
  }
  return xml
}

/** One list shape for every directory: what the app draws. */
function collectShows(
  rows: unknown,
  read: (row: Record<string, unknown>) => Record<string, unknown> | null,
): DirectoryShow[] {
  const text = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined
  const seen = new Set<string>()
  const shows: DirectoryShow[] = []
  for (const row of Array.isArray(rows) ? rows : []) {
    const show = row && typeof row === 'object' ? read(row) : null
    const feedUrl = typeof show?.feedUrl === 'string' ? show.feedUrl : ''
    const title = text(show?.title)
    if (!/^https?:\/\//i.test(feedUrl) || !title || seen.has(feedUrl)) continue
    seen.add(feedUrl)
    shows.push({
      feedUrl,
      title,
      author: text(show?.author),
      imageUrl: text(show?.imageUrl),
      language: text(show?.language),
    })
  }
  return shows
}

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-1',
    new TextEncoder().encode(text),
  )
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Podcast Index (podcastindex.org): about 4.7 million feeds. Each request is
 * signed with the key, the secret and the time, which is why the search has
 * to be made from here and never from the app.
 */
async function searchPodcastIndex(
  term: string,
  key: string,
  secret: string,
): Promise<DirectoryShow[]> {
  const url = new URL(PODCAST_INDEX_URL)
  url.searchParams.set('q', term)
  url.searchParams.set('max', String(SEARCH_COUNT))
  const date = String(Math.floor(Date.now() / 1000))
  const res = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      'X-Auth-Key': key,
      'X-Auth-Date': date,
      Authorization: await sha1Hex(key + secret + date),
    },
  })
  if (!res.ok) throw new Error(`Podcast Index answered ${res.status}`)
  const body = await res.json()
  return collectShows(body?.feeds, row =>
    // A feed the index has marked dead no longer answers.
    row.dead
      ? null
      : {
          feedUrl: row.url,
          title: row.title,
          author: row.author || row.ownerName,
          imageUrl: row.artwork || row.image,
          language: row.language,
        },
  )
}

/** fyyd.de: a small open index run from Germany, needing no key. */
async function searchFyyd(term: string): Promise<DirectoryShow[]> {
  const url = new URL(FYYD_URL)
  url.searchParams.set('term', term)
  url.searchParams.set('count', String(SEARCH_COUNT))
  const res = await fetch(url.toString(), {
    headers: {Accept: 'application/json', 'User-Agent': USER_AGENT},
  })
  if (!res.ok) throw new Error(`Directory answered ${res.status}`)
  const body = await res.json()
  return collectShows(body?.data, row => ({
    feedUrl: row.xmlURL,
    title: row.title,
    author: row.author,
    // The show's own cover. The directory's thumbnails refuse outside pages.
    imageUrl: row.imgURL,
    language: row.language,
  }))
}

/**
 * Search a podcast directory and return a short list of shows with their feed
 * addresses, and which directory answered. Podcast Index is used when its key
 * and secret are set; without them the search falls back to fyyd. The
 * directory is asked from here, so it sees this service and the search words,
 * never the listener.
 */
async function searchDirectory(
  term: string,
): Promise<{source: string; shows: DirectoryShow[]}> {
  const key = env('PODCAST_INDEX_KEY')
  const secret = env('PODCAST_INDEX_SECRET')
  if (key && secret) {
    return {
      source: 'podcastindex',
      shows: await searchPodcastIndex(term, key, secret),
    }
  }
  return {source: 'fyyd', shows: await searchFyyd(term)}
}

/** Fetch with every redirect hop held to the same rules as the first request. */
async function fetchFeed(target: URL): Promise<Response | null> {
  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicTarget(current)) return null
    const res = await fetch(current.toString(), {
      redirect: 'manual',
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.8',
        // Podcast hosts ask clients to say who they are.
        'User-Agent': USER_AGENT,
      },
    })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) return res
      current = new URL(location, current)
      continue
    }
    return res
  }
  return null
}

/*
 * Episode anchors.
 *
 * Comments on an episode are replies to a post, so each episode gets one: its
 * anchor, written here by an account mu runs, the first time someone
 * comments. The post's record key is worked out from the feed address and
 * the episode's id, so the app knows where an episode's post is without
 * asking. The sums below are the same as in
 * src/features/podcasts/moments/anchor.ts. Change both.
 */

const POST_COLLECTION = 'app.bsky.feed.post'
const EPISODE_FIELD = 'network.eurosky.podcastEpisode'
const TID_CHARS = '234567abcdefghijklmnopqrstuvwxyz'
const TID_BASE_MICROS = 1704067200000000
const MAX_POST_TEXT = 280

function hashPair(text: string): [number, number] {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return [h1 >>> 0, h2 >>> 0]
}

function base32(value: number, length: number): string {
  let out = ''
  let rest = value
  for (let i = 0; i < length; i++) {
    out = TID_CHARS[rest % 32] + out
    rest = Math.floor(rest / 32)
  }
  return out
}

function episodeAnchorRkey(feedUrl: string, episodeId: string): string {
  const [h1, h2] = hashPair(`${feedUrl}\n${episodeId}`)
  const micros = TID_BASE_MICROS + (h1 % 8192) * 4294967296 + h2
  const clockId = (h1 >>> 13) & 1023
  return base32(micros, 11) + base32(clockId, 2)
}

/** Feed text as a reader would see it: no CDATA wrapper, entities, or runs of space. */
function plainText(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_: string, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16) || 32),
    )
    .replace(/&#(\d+);/g, (_: string, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10) || 32),
    )
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function tagText(block: string, name: string): string {
  const m = block.match(
    new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'),
  )
  return m ? plainText(m[1]) : ''
}

function secureUrl(value: string, base: string): string {
  try {
    const url = new URL(plainText(value), base)
    if (url.protocol === 'http:') url.protocol = 'https:'
    return url.toString()
  } catch {
    return ''
  }
}

/**
 * Find an episode in its feed by the id the app knows it by: its guid, or
 * its media address when the feed gives none. Returns what the post says
 * about it, or null when the feed has no such episode, which is what stops
 * this service from posting about things that are not there.
 */
function findEpisode(
  xml: string,
  feedUrl: string,
  id: string,
): {title: string; showTitle: string} | null {
  const firstItem = xml.search(/<item[\s>]/i)
  const showTitle = tagText(
    firstItem < 0 ? xml : xml.slice(0, firstItem),
    'title',
  )
  const wanted = plainText(id)
  const items = /<item[\s>][\s\S]*?<\/item>/gi
  let match: RegExpExecArray | null
  while ((match = items.exec(xml))) {
    const block = match[0]
    const guid = tagText(block, 'guid')
    let found = guid !== '' && guid === wanted
    if (!found && !guid) {
      for (const raw of block.match(/<enclosure\b[^>]*>/gi) ?? []) {
        const url = raw.match(/\surl=(?:"([^"]*)"|'([^']*)')/i)
        if (url && secureUrl(url[1] ?? url[2], feedUrl) === id) found = true
      }
    }
    if (!found) continue
    const title = tagText(block, 'title') || tagText(block, 'itunes:title')
    return title ? {title, showTitle} : null
  }
  return null
}

function clip(text: string, max: number): string {
  const chars = Array.from(text)
  return chars.length <= max ? text : chars.slice(0, max - 1).join('') + '…'
}

/** The post an episode's comments reply to. */
function buildAnchorRecord({
  feedUrl,
  id,
  title,
  showTitle,
  appUrl,
  now,
}: Record<string, string>) {
  const page = `${appUrl}/podcasts/episode?feed=${encodeURIComponent(
    feedUrl,
  )}&id=${encodeURIComponent(id)}`
  return {
    $type: POST_COLLECTION,
    text: clip(showTitle ? `${showTitle}: ${title}` : title, MAX_POST_TEXT),
    createdAt: now,
    embed: {
      $type: 'app.bsky.embed.external',
      external: {
        uri: page,
        title: clip(title, 200),
        description: clip(
          showTitle
            ? `An episode of ${showTitle}. Comments here are linked to moments in it.`
            : 'Comments here are linked to moments in this episode.',
          280,
        ),
      },
    },
    [EPISODE_FIELD]: {
      $type: EPISODE_FIELD,
      feedUrl,
      guid: id,
      title: clip(title, 300),
      ...(showTitle ? {showTitle: clip(showTitle, 300)} : {}),
    },
  }
}

/** The anchor account's session, kept while this process lives. */
type AnchorSession = {did: string; accessJwt: string}
type AnchorConfig = {
  identifier: string
  password: string
  pdsUrl: string
  appUrl: string
}
let anchorSession: AnchorSession | null = null

async function signIn(config: AnchorConfig): Promise<AnchorSession> {
  const res = await fetch(
    `${config.pdsUrl}/xrpc/com.atproto.server.createSession`,
    {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        identifier: config.identifier,
        password: config.password,
      }),
    },
  )
  if (!res.ok) throw new Error(`Anchor account sign-in answered ${res.status}`)
  const body = await res.json()
  const session = {did: body.did, accessJwt: body.accessJwt}
  anchorSession = session
  return session
}

async function readAnchor(
  config: AnchorConfig,
  did: string,
  rkey: string,
): Promise<{uri: string; cid: string} | null> {
  const url = new URL(`${config.pdsUrl}/xrpc/com.atproto.repo.getRecord`)
  url.searchParams.set('repo', did)
  url.searchParams.set('collection', POST_COLLECTION)
  url.searchParams.set('rkey', rkey)
  const res = await fetch(url.toString())
  if (!res.ok) return null
  const body = await res.json()
  return typeof body?.uri === 'string' ? {uri: body.uri, cid: body.cid} : null
}

async function writeAnchor(
  config: AnchorConfig,
  session: AnchorSession,
  rkey: string,
  record: unknown,
): Promise<Response> {
  return fetch(`${config.pdsUrl}/xrpc/com.atproto.repo.createRecord`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.accessJwt}`,
    },
    body: JSON.stringify({
      repo: session.did,
      collection: POST_COLLECTION,
      rkey,
      record,
    }),
  })
}

/** Whether Podcast Index lists a feed, and has not marked it dead. */
async function isListedFeed(
  feedUrl: string,
  key: string,
  secret: string,
): Promise<boolean> {
  const url = new URL(PODCAST_INDEX_FEED_URL)
  url.searchParams.set('url', feedUrl)
  const date = String(Math.floor(Date.now() / 1000))
  const res = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      'X-Auth-Key': key,
      'X-Auth-Date': date,
      Authorization: await sha1Hex(key + secret + date),
    },
  })
  if (!res.ok) throw new Error(`Podcast Index answered ${res.status}`)
  const body = await res.json()
  const feed = Array.isArray(body?.feed) ? body.feed[0] : body?.feed
  return !!feed?.id && !feed.dead
}

/**
 * Make sure an episode has its anchor post, and say where it is. Answers
 * `{status, body}` for the HTTP layer.
 *
 * Anyone can call this, and the result is a post from an account mu runs,
 * so it is careful about what it will write: only for a show Podcast Index
 * lists (unless ANCHOR_ALLOW_UNLISTED=true, for local use), only for an
 * episode that is in that show's feed, and only its title and the show's.
 */
async function ensureAnchor({
  feedUrl,
  id,
}: {
  feedUrl?: unknown
  id?: unknown
}): Promise<{status: number; body: Record<string, unknown>}> {
  const identifier = env('ANCHOR_IDENTIFIER')
  const password = env('ANCHOR_APP_PASSWORD')
  if (!identifier || !password) {
    return {status: 503, body: {error: 'Episode comments are not set up'}}
  }
  const config: AnchorConfig = {
    identifier,
    password,
    pdsUrl: (env('ANCHOR_PDS_URL') || 'https://eurosky.social').replace(
      /\/$/,
      '',
    ),
    appUrl: (env('PUBLIC_APP_URL') || 'https://mu.social').replace(/\/$/, ''),
  }
  if (
    typeof feedUrl !== 'string' ||
    typeof id !== 'string' ||
    !id ||
    id.length > 2048 ||
    feedUrl.length > 2048
  ) {
    return {status: 400, body: {error: 'Missing or invalid feedUrl or id'}}
  }
  let target: URL
  try {
    target = new URL(feedUrl)
  } catch {
    return {status: 400, body: {error: 'Missing or invalid feedUrl or id'}}
  }
  if (!isPublicTarget(target)) {
    return {status: 403, body: {error: 'Host not allowed'}}
  }

  const rkey = episodeAnchorRkey(feedUrl, id)
  let session = anchorSession ?? (await signIn(config))
  const existing = await readAnchor(config, session.did, rkey)
  if (existing) return {status: 200, body: existing}

  const key = env('PODCAST_INDEX_KEY')
  const secret = env('PODCAST_INDEX_SECRET')
  if (key && secret) {
    if (!(await isListedFeed(feedUrl, key, secret))) {
      return {status: 403, body: {error: 'Show not listed'}}
    }
  } else if (env('ANCHOR_ALLOW_UNLISTED') !== 'true') {
    return {status: 503, body: {error: 'Episode comments are not set up'}}
  }

  const upstream = await fetchFeed(target)
  if (!upstream || !upstream.ok) {
    return {status: 502, body: {error: 'Feed could not be read'}}
  }
  const xml = await upstream.text()
  const maxBytes = Number(env('MAX_BYTES') || String(16 * 1024 * 1024))
  if (xml.length > maxBytes || !looksLikeFeed(xml)) {
    return {status: 415, body: {error: 'Not a feed'}}
  }
  const episode = findEpisode(xml, feedUrl, id)
  if (!episode) return {status: 404, body: {error: 'No such episode'}}

  const record = buildAnchorRecord({
    feedUrl,
    id,
    title: episode.title,
    showTitle: episode.showTitle,
    appUrl: config.appUrl,
    now: new Date().toISOString(),
  })
  let res = await writeAnchor(config, session, rkey, record)
  if (res.status === 400 || res.status === 401) {
    // The session may have run out; a fresh one settles it either way.
    session = await signIn(config)
    res = await writeAnchor(config, session, rkey, record)
  }
  if (res.ok) {
    const body = await res.json()
    return {status: 200, body: {uri: body.uri, cid: body.cid}}
  }
  // Two first comments at once: the other request wrote it.
  const raced = await readAnchor(config, session.did, rkey)
  if (raced) return {status: 200, body: raced}
  return {
    status: 502,
    body: {error: `Post could not be written (${res.status})`},
  }
}

function json(
  status: number,
  error: string,
  headers: Record<string, string>,
): Response {
  return new Response(JSON.stringify({error}), {
    status,
    // Errors are not worth caching for as long as feeds.
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=30',
    },
  })
}

BunnySDK.net.http.serve(async (req: Request): Promise<Response> => {
  const headers = baseHeaders()

  if (req.method === 'OPTIONS') {
    return new Response(null, {status: 204, headers})
  }
  const params = new URL(req.url).searchParams

  if (req.method === 'POST' && params.has('anchor')) {
    const fresh = {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    try {
      const raw = await req.text()
      if (raw.length > 8192) return json(413, 'Too large', headers)
      const result = await ensureAnchor(JSON.parse(raw || '{}'))
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: fresh,
      })
    } catch (err) {
      return json(502, String(err), headers)
    }
  }
  if (req.method !== 'GET') {
    return new Response(null, {status: 405, headers})
  }

  const search = params.get('search')
  if (search !== null) {
    const term = search.trim().slice(0, 100)
    if (term.length < 2) return json(400, 'Search too short', headers)
    try {
      return new Response(JSON.stringify(await searchDirectory(term)), {
        status: 200,
        headers: {...headers, 'Content-Type': 'application/json'},
      })
    } catch (err) {
      return json(502, String(err), headers)
    }
  }

  let target: URL
  try {
    target = new URL(params.get('url') || '')
  } catch {
    return json(400, 'Missing or invalid url param', headers)
  }
  if (!isPublicTarget(target)) return json(403, 'Host not allowed', headers)

  const maxBytes = Number(env('MAX_BYTES') || String(16 * 1024 * 1024))
  const maxItems = Number(env('MAX_ITEMS') || '150')

  try {
    const upstream = await fetchFeed(target)
    if (!upstream) return json(403, 'Host not allowed', headers)
    if (!upstream.ok) {
      return json(upstream.status, `Feed answered ${upstream.status}`, headers)
    }
    const declared = Number(upstream.headers.get('content-length') || 0)
    if (declared > maxBytes) return json(413, 'Feed too large', headers)
    const text = await upstream.text()
    if (text.length > maxBytes) return json(413, 'Feed too large', headers)
    if (!looksLikeFeed(text)) return json(415, 'Not a feed', headers)

    return new Response(trimFeed(text, maxItems), {
      status: 200,
      headers: {...headers, 'Content-Type': 'application/xml; charset=utf-8'},
    })
  } catch (err) {
    return json(502, String(err), headers)
  }
})
