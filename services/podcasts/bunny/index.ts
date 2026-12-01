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
 * Config (Bunny dashboard -> script -> Env Configuration), all optional:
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
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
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
  if (req.method !== 'GET') {
    return new Response(null, {status: 405, headers})
  }

  const params = new URL(req.url).searchParams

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
