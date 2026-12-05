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
 * Only shows that Apple Podcasts lists are served or found, as a light guard
 * against junk feeds (see "Apple listing" below).
 *
 * Config (Bunny dashboard -> script -> Env Configuration), all optional:
 *   REQUIRE_APPLE_LISTING  'false' serves any podcast feed (default on).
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
/** Asked of the directory, to have enough left after unlisted shows go. */
const SEARCH_ASKED = 40
const PODCAST_INDEX_URL = 'https://api.podcastindex.org/api/1.0/search/byterm'
const PODCAST_INDEX_FEED_URL =
  'https://api.podcastindex.org/api/1.0/podcasts/byfeedurl'
const APPLE_SEARCH_URL = 'https://itunes.apple.com/search'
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
  url.searchParams.set('max', String(SEARCH_ASKED))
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
  // Asked for more than are shown: some are left out as unlisted.
  const listed = await keepListed(
    (Array.isArray(body?.feeds) ? body.feeds : []).filter(
      (row: Record<string, unknown> | null) => row && !row.dead,
    ),
  )
  return collectShows(listed.slice(0, SEARCH_COUNT), row =>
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

/*
 * Apple listing.
 *
 * A light guard against junk: the player only shows podcasts that Apple
 * Podcasts lists, since Apple reviews what it lists. A feed is read on a
 * listener's word (a pasted address, a link in someone's post), so without
 * this anyone could have the app show a feed they made up.
 *
 * Two questions, the second only when the first says no:
 *  1. Podcast Index, by the feed's address: does it know an Apple id for it?
 *  2. Apple's own search, by the show's title: does it list a show with this
 *     feed address, or with this title and author? Publishers often serve
 *     one show at several addresses, and both directories know only one, so
 *     the address alone would turn away about one well-known show in five.
 *
 * It is a filter, not proof: a feed that copies a listed show's title and
 * author passes the second question.
 */

const LISTED_FOR = 24 * 60 * 60 * 1000
const UNLISTED_FOR = 60 * 60 * 1000
const MAX_REMEMBERED = 5000
const listings = new Map<string, {listed: boolean; until: number}>()

function tidyText(value: unknown): string {
  return (
    String(value ?? '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      // Letters and digits of any script: half of Europe does not write in a-z.
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  )
}

function sameText(a: unknown, b: unknown): boolean {
  return tidyText(a) !== '' && tidyText(a) === tidyText(b)
}

/**
 * One title begins with the other, as when a feed adds its publisher's name
 * ("Show - Publisher") to the title Apple has. Too loose alone; used only
 * together with the same author.
 */
function startsAlike(a: unknown, b: unknown): boolean {
  const x = tidyText(a)
  const y = tidyText(b)
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length >= 6 && long.startsWith(short)
}

function sameFeed(a: unknown, b: unknown): boolean {
  const tidy = (value: unknown) =>
    String(value ?? '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, '')
      .toLowerCase()
  return tidy(a) !== '' && tidy(a) === tidy(b)
}

/** What a feed says its show is called and who makes it. */
type ShowIdentity = {title: string; author: string}

function showIdentity(xml: string): ShowIdentity {
  const firstItem = xml.search(/<item[\s>]/i)
  const head = firstItem < 0 ? xml : xml.slice(0, firstItem)
  const text = (name: string) => {
    const m = head.match(
      new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'),
    )
    return m
      ? m[1]
          .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&#39;|&apos;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/\s+/g, ' ')
          .trim()
      : ''
  }
  return {title: text('title'), author: text('itunes:author')}
}

/** Whether one of Apple's search results is the show a feed describes. */
function isSameShow(
  result: Record<string, unknown> | null | undefined,
  feedUrl: string,
  identity: ShowIdentity,
): boolean {
  if (sameFeed(result?.feedUrl, feedUrl)) return true
  const sameAuthor = sameText(result?.artistName, identity.author)
  if (sameText(result?.collectionName, identity.title)) {
    // A feed that names no author is matched on its title alone.
    return !identity.author || sameAuthor
  }
  return sameAuthor && startsAlike(result?.collectionName, identity.title)
}

async function askPodcastIndex(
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
  // It answers 400 for an address it does not know.
  if (res.status === 400) return false
  if (!res.ok) throw new Error(`Podcast Index answered ${res.status}`)
  const body = await res.json()
  const feed = Array.isArray(body?.feed) ? body.feed[0] : body?.feed
  return Number(feed?.itunesId) > 0 && !feed.dead
}

async function askApple(
  feedUrl: string,
  identity: ShowIdentity,
): Promise<boolean> {
  if (!identity.title) return false
  const url = new URL(APPLE_SEARCH_URL)
  url.searchParams.set('media', 'podcast')
  url.searchParams.set('entity', 'podcast')
  url.searchParams.set('limit', '25')
  url.searchParams.set('term', identity.title.slice(0, 200))
  const res = await fetch(url.toString(), {
    headers: {Accept: 'application/json'},
  })
  if (!res.ok) throw new Error(`Apple answered ${res.status}`)
  const body = await res.json()
  const results = Array.isArray(body?.results) ? body.results : []
  return results.some((result: Record<string, unknown>) =>
    isSameShow(result, feedUrl, identity),
  )
}

function remember(feedUrl: string, listed: boolean) {
  if (listings.size >= MAX_REMEMBERED) listings.clear()
  listings.set(feedUrl, {
    listed,
    until: Date.now() + (listed ? LISTED_FOR : UNLISTED_FOR),
  })
}

/** Search results without an Apple id that one search may ask Apple about. */
const MAX_ASKED_PER_SEARCH = 3

/**
 * Keep the search results that Apple lists. Most carry an Apple id and are
 * kept as they are. Podcast Index lacks the id for some shows that are
 * listed all the same, so the first few without one are put to Apple by
 * title and author; the rest are left out, as is any Apple cannot be asked
 * about. What is learned is remembered for when the show is opened.
 */
async function keepListed(
  rows: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  if (env('REQUIRE_APPLE_LISTING') === 'false') return rows
  let asked = 0
  const checked = await Promise.all(
    rows.map(async (row: Record<string, unknown>) => {
      if (Number(row?.itunesId) > 0) {
        if (typeof row.url === 'string') remember(row.url, true)
        return true
      }
      if (typeof row?.url !== 'string' || typeof row.title !== 'string') {
        return false
      }
      const known = listings.get(row.url)
      if (known && known.until > Date.now()) return known.listed
      if (asked >= MAX_ASKED_PER_SEARCH) return false
      asked++
      try {
        const listed = await askApple(row.url, {
          title: row.title,
          author: typeof row.author === 'string' ? row.author : '',
        })
        remember(row.url, listed)
        return listed
      } catch {
        return false
      }
    }),
  )
  return rows.filter((_, i) => checked[i])
}

/**
 * Whether Apple Podcasts lists the show behind a feed: 'listed', 'unlisted',
 * or 'unknown' when no directory said yes and one of them could not be
 * asked. Yes is remembered for a day and no for an hour; unknown is not
 * remembered, and the caller refuses it.
 *
 * Unknown used to count as yes, so that an outage elsewhere would not stop
 * shows opening. But Apple's search stops answering after about 20
 * questions a minute, and anyone can ask those questions through this
 * service, so that made the check something an attacker could switch off.
 * A show already known to be listed is unaffected while it is remembered.
 */
async function checkListing(
  feedUrl: string,
  xml: string,
): Promise<'listed' | 'unlisted' | 'unknown'> {
  if (env('REQUIRE_APPLE_LISTING') === 'false') return 'listed'
  const known = listings.get(feedUrl)
  if (known && known.until > Date.now()) {
    return known.listed ? 'listed' : 'unlisted'
  }

  const key = env('PODCAST_INDEX_KEY')
  const secret = env('PODCAST_INDEX_SECRET')
  let unanswered = false
  let listed = false
  if (key && secret) {
    try {
      listed = await askPodcastIndex(feedUrl, key, secret)
    } catch {
      unanswered = true
    }
  }
  if (!listed) {
    try {
      listed = await askApple(feedUrl, showIdentity(xml))
    } catch {
      unanswered = true
    }
  }
  if (!listed && unanswered) return 'unknown'
  remember(feedUrl, listed)
  return listed ? 'listed' : 'unlisted'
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
    const listing = await checkListing(target.toString(), text)
    if (listing === 'unlisted') return json(403, 'Show not listed', headers)
    if (listing === 'unknown') {
      return json(503, 'Listing could not be checked', headers)
    }

    return new Response(trimFeed(text, maxItems), {
      status: 200,
      headers: {...headers, 'Content-Type': 'application/xml; charset=utf-8'},
    })
  } catch (err) {
    return json(502, String(err), headers)
  }
})
