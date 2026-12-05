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
 * Only shows that Apple Podcasts lists are served or found, and only from the
 * address Apple gives for them (see "Apple listing" below). A feed at another
 * address of a listed show gets a 409 with `canonical`, Apple's address, which
 * the app opens instead.
 *
 * Limits: questions to Apple and searches are counted, roughly (see "Limits"
 * below). The flood limit, in requests a
 * second from one address, is a setting on the pull zone, not in here.
 *
 * Config (Bunny dashboard -> script -> Env Configuration), all optional:
 *   REQUIRE_APPLE_LISTING  'false' serves any podcast feed (default on).
 *   ALLOWED_FEEDS          feed addresses, comma separated, of shows Apple
 *                          lists without giving their address.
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
const APPLE_LOOKUP_URL = 'https://itunes.apple.com/lookup'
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

/**
 * Which running copy of the script answered, and how many requests it has
 * seen. Counts are kept per copy (see "Limits"), so this is how to tell how
 * far they can be trusted.
 */
const COPY = Math.random().toString(36).slice(2, 8)
let served = 0

function baseHeaders(): Record<string, string> {
  const cacheSeconds = Number(env('CACHE_SECONDS') || '900')
  return {
    'X-Copy': `${COPY}.${++served}`,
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

/*
 * Limits.
 *
 * Three things here are not ours to spend freely: Apple answers about 20
 * questions a minute from one address, Podcast Index is asked with our key,
 * and anyone can ask through this service. So questions to Apple are
 * counted, and so are searches that have to go to the directory, per
 * listener address and overall.
 *
 * Counts are kept in memory, and Bunny runs about ten copies of the script
 * at one location (measured 5 December 2026 with the X-Copy header), each
 * with its own count and each request going to any of them. The numbers
 * below are therefore a tenth of what is meant: 2 questions to Apple a copy
 * is about 20 a minute, and 10 searches from an address a copy is about
 * 100. They are rough, and exact ones need a shared store. The flood limit,
 * in requests a second from one address, is set on the pull zone.
 */
const MINUTE = 60 * 1000
const APPLE_PER_MINUTE = 2
const SEARCHES_PER_ADDRESS = 10
const SEARCHES_PER_MINUTE = 120
const MAX_COUNTED = 10000
const RETRY_AFTER = '60'
const counters = new Map<string, {start: number; count: number}>()

/** Count one more for `key` in its minute. False once `max` is reached. */
function allow(key: string, max: number, now = Date.now()): boolean {
  let counter = counters.get(key)
  if (!counter || now - counter.start >= MINUTE) {
    if (counters.size >= MAX_COUNTED) {
      for (const [name, old] of counters) {
        if (now - old.start >= MINUTE) counters.delete(name)
      }
    }
    // Still full of live counts: many addresses at once. Only theirs go.
    if (counters.size >= MAX_COUNTED) {
      for (const name of counters.keys()) {
        if (name.startsWith('search:')) counters.delete(name)
      }
    }
    counter = {start: now, count: 0}
    counters.set(key, counter)
  }
  if (counter.count >= max) return false
  counter.count++
  return true
}

/** Whether one more search may go to the directory for this address. */
function allowSearch(address: string, now = Date.now()): boolean {
  // The address first, so that one busy address does not use up the rest.
  if (address && !allow(`search:${address}`, SEARCHES_PER_ADDRESS, now)) {
    return false
  }
  return allow('search', SEARCHES_PER_MINUTE, now)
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
 * The player only shows podcasts that Apple Podcasts lists, since Apple
 * reviews what it lists. A feed is read on a listener's word (a pasted
 * address, a link in someone's post), so without this anyone could have the
 * app show a feed they made up.
 *
 * The rule is strict: a feed is fetched for a listener only from an address
 * that Apple gives for a show. A feed is one of:
 *
 *  - listed: Apple gives this very address for a show. Served.
 *  - moved: Apple lists the show, at another address. Publishers serve one
 *    show at several addresses, and a made-up feed can copy a show's title
 *    and author. Either way the answer is Apple's address, and the app goes
 *    there, so a copy only ever sends people to the real show.
 *  - unlisted: Apple lists no such show. Refused.
 *  - unknown: Apple could not be asked. Refused, and not remembered. It
 *    used to be served, but Apple's search stops answering after about 20
 *    questions a minute and anyone can ask them through this service.
 *
 * How Apple's address is found:
 *  1. Podcast Index, by the feed's address, gives the show's Apple id, and
 *     Apple's lookup gives that id's address.
 *  2. Otherwise Apple's search, by the show's title: a result with this very
 *     address, or with the same title and author.
 *
 * Apple gives no address for a few shows it lists. Where Podcast Index has
 * the Apple id for the feed, that is taken as Apple's word. The rest can be
 * named in ALLOWED_FEEDS.
 */

/** How long an answer is kept, here and (for a no) at the edge. */
const REMEMBERED_FOR = 24 * 60 * 60 * 1000
const MAX_REMEMBERED = 5000
type Listing =
  {status: 'listed' | 'unlisted' | 'unknown'} | {status: 'moved'; url: string}
type ShowIdentity = {title: string; author: string}

const listings = new Map<string, {listing: Listing; until: number}>()

/**
 * Shows that Apple lists without giving their feed address, so that nothing
 * above can vouch for them. Checked by hand; ALLOWED_FEEDS adds to these.
 */
const HAND_CHECKED_FEEDS = [
  // Affaires sensibles, France Inter (Apple id 912451024), at the three
  // addresses Radio France serves it from.
  'https://radiofrance-podcast.net/podcast09/rss_13940.xml',
  'https://radiofrance-podcast.net/podcast09/podcast_0b91efaf-26e6-11e4-907f-782bcb6744eb.xml',
  'https://radiofrance-podcast.net/podcast09/35099478-7c72-4f9e-a6de-1b928400e9e5/rss_13940.xml',
]

function tidyText(value: unknown): string {
  return (
    String(value ?? '')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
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

function tidyFeed(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase()
}

function sameFeed(a: unknown, b: unknown): boolean {
  return tidyFeed(a) !== '' && tidyFeed(a) === tidyFeed(b)
}

/** An address from Apple, as one this service would fetch, or undefined. */
function appleAddress(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value.trim())
    if (url.protocol === 'http:') url.protocol = 'https:'
    return url.protocol === 'https:' && isPublicTarget(url)
      ? url.toString()
      : undefined
  } catch {
    return undefined
  }
}

/** What a feed says its show is called and who makes it. */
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

/** Whether one of Apple's search results has a show's title and author. */
function isSameShow(
  result: Record<string, unknown> | null | undefined,
  identity: ShowIdentity,
): boolean {
  const sameAuthor = sameText(result?.artistName, identity.author)
  if (sameText(result?.collectionName, identity.title)) {
    // A feed that names no author is matched on its title alone.
    return !identity.author || sameAuthor
  }
  return sameAuthor && startsAlike(result?.collectionName, identity.title)
}

/** The Apple id Podcast Index has for a feed's address, or 0. */
async function askPodcastIndex(
  feedUrl: string,
  key: string,
  secret: string,
): Promise<number> {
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
  if (res.status === 400) return 0
  if (!res.ok) throw new Error(`Podcast Index answered ${res.status}`)
  const body = await res.json()
  const feed = Array.isArray(body?.feed) ? body.feed[0] : body?.feed
  const id = Number(feed?.itunesId)
  return id > 0 && !feed.dead ? id : 0
}

async function askAppleJson(url: URL): Promise<Record<string, unknown>[]> {
  // Over budget counts as Apple not answering: see checkListing.
  if (!allow('apple', APPLE_PER_MINUTE)) throw new Error('Apple budget spent')
  const res = await fetch(url.toString(), {
    headers: {Accept: 'application/json'},
  })
  if (!res.ok) throw new Error(`Apple answered ${res.status}`)
  const body = await res.json()
  return Array.isArray(body?.results) ? body.results : []
}

/** The address Apple gives for a show id, or undefined if it gives none. */
async function appleAddressOf(id: number): Promise<string | undefined> {
  const url = new URL(APPLE_LOOKUP_URL)
  url.searchParams.set('id', String(id))
  const results = await askAppleJson(url)
  return appleAddress(results[0]?.feedUrl)
}

/**
 * Apple's search, asked by a show's title: the result with this very
 * address, else one with the same title and author.
 */
async function searchApple(
  feedUrl: string,
  identity: ShowIdentity,
): Promise<Listing> {
  if (!identity.title) return {status: 'unlisted'}
  const url = new URL(APPLE_SEARCH_URL)
  url.searchParams.set('media', 'podcast')
  url.searchParams.set('entity', 'podcast')
  url.searchParams.set('limit', '25')
  url.searchParams.set('term', identity.title.slice(0, 200))
  const results = await askAppleJson(url)
  if (results.some(result => sameFeed(result?.feedUrl, feedUrl))) {
    return {status: 'listed'}
  }
  for (const result of results) {
    if (!isSameShow(result, identity)) continue
    const address = appleAddress(result?.feedUrl)
    if (address) return {status: 'moved', url: address}
  }
  return {status: 'unlisted'}
}

function remember(feedUrl: string, listing: Listing): Listing {
  if (listings.size >= MAX_REMEMBERED) listings.clear()
  listings.set(feedUrl, {
    listing,
    until: Date.now() + REMEMBERED_FOR,
  })
  return listing
}

function recall(feedUrl: string): Listing | undefined {
  const known = listings.get(feedUrl)
  return known && known.until > Date.now() ? known.listing : undefined
}

function handChecked(feedUrl: string): boolean {
  const extra = String(env('ALLOWED_FEEDS') ?? '')
    .split(',')
    .filter(Boolean)
  return [...HAND_CHECKED_FEEDS, ...extra].some(feed => sameFeed(feed, feedUrl))
}

/**
 * Where a feed stands with Apple: `{status: 'listed'}`, `{status: 'moved',
 * url}`, `{status: 'unlisted'}` or `{status: 'unknown'}`. See "Apple
 * listing" above. `identity` is the show's title and author, from the feed
 * or from a search result.
 */
async function checkListing(
  feedUrl: string,
  identity: ShowIdentity,
): Promise<Listing> {
  if (env('REQUIRE_APPLE_LISTING') === 'false') return {status: 'listed'}
  if (handChecked(feedUrl)) return {status: 'listed'}
  const known = recall(feedUrl)
  if (known) return known

  const key = env('PODCAST_INDEX_KEY')
  const secret = env('PODCAST_INDEX_SECRET')
  let unanswered = false

  let appleId = 0
  if (key && secret) {
    try {
      appleId = await askPodcastIndex(feedUrl, key, secret)
    } catch {
      unanswered = true
    }
  }
  if (appleId > 0) {
    try {
      const address = await appleAddressOf(appleId)
      // No address from Apple: the index's Apple id is taken as its word.
      if (!address || sameFeed(address, feedUrl)) {
        return remember(feedUrl, {status: 'listed'})
      }
      return remember(feedUrl, {status: 'moved', url: address})
    } catch {
      /*
       * Apple cannot be asked, but the index vouches for this address, and
       * nobody can make the index say so. Served, and asked again next time.
       */
      return {status: 'listed'}
    }
  }

  try {
    const found = await searchApple(feedUrl, identity)
    if (found.status !== 'unlisted' || !unanswered) {
      return remember(feedUrl, found)
    }
  } catch {
    // Falls through to unknown.
  }
  return {status: 'unknown'}
}

/** Search results without an Apple id that one search may ask Apple about. */
const MAX_ASKED_PER_SEARCH = 3

/**
 * Keep the search results that Apple lists. Most carry an Apple id and are
 * kept as they are; opening one checks its address. Podcast Index lacks the
 * id for some shows that are listed all the same, so the first few without
 * one are put to Apple by title and author, and shown at Apple's address
 * for them. The rest are left out, as is any Apple cannot be asked about.
 */
async function keepListed(
  rows: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  if (env('REQUIRE_APPLE_LISTING') === 'false') return rows
  let asked = 0
  const checked = await Promise.all(
    rows.map(async (row: Record<string, unknown>) => {
      if (Number(row?.itunesId) > 0) return row
      if (typeof row?.url !== 'string' || typeof row.title !== 'string') {
        return null
      }
      if (handChecked(row.url)) return row
      let listing = recall(row.url)
      if (!listing) {
        if (asked >= MAX_ASKED_PER_SEARCH) return null
        asked++
        try {
          listing = remember(
            row.url,
            await searchApple(row.url, {
              title: row.title,
              author: typeof row.author === 'string' ? row.author : '',
            }),
          )
        } catch {
          return null
        }
      }
      if (listing.status === 'listed') return row
      if (listing.status === 'moved') return {...row, url: listing.url}
      return null
    }),
  )
  return checked.filter((row): row is Record<string, unknown> => row !== null)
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
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify({error}), {
    status,
    // Errors are not worth caching for as long as feeds.
    headers: {
      ...headers,
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=30',
      ...extra,
    },
  })
}

/**
 * The listener's address, as Bunny passes it on. Without one the search is
 * still counted overall.
 */
function clientAddress(req: Request): string {
  const real = req.headers.get('x-real-ip')
  if (real) return real.trim()
  // Bunny writes "its own address, the listener's": the last is the one.
  const forwarded = req.headers.get('x-forwarded-for')
  return forwarded ? (forwarded.split(',').pop() ?? '').trim() : ''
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
    if (!allowSearch(clientAddress(req))) {
      // Never cached: it is this listener's answer, not the search's.
      return json(429, 'Too many searches', headers, {
        'Cache-Control': 'no-store',
        'Retry-After': RETRY_AFTER,
      })
    }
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
    const listing = await checkListing(target.toString(), showIdentity(text))
    if (listing.status === 'moved') {
      return new Response(
        JSON.stringify({error: 'Show moved', canonical: listing.url}),
        {
          status: 409,
          headers: {
            ...headers,
            'Content-Type': 'application/json',
            'Cache-Control': 'public, max-age=300',
          },
        },
      )
    }
    if (listing.status === 'unlisted') {
      // Kept at the edge as long as it is kept here, so that asking for
      // the same address again costs no fetch and no question to Apple.
      return json(403, 'Show not listed', headers, {
        'Cache-Control': `public, max-age=3600, s-maxage=${REMEMBERED_FOR / 1000}`,
      })
    }
    if (listing.status === 'unknown') {
      return json(503, 'Listing could not be checked', headers, {
        'Retry-After': RETRY_AFTER,
      })
    }

    return new Response(trimFeed(text, maxItems), {
      status: 200,
      headers: {...headers, 'Content-Type': 'application/xml; charset=utf-8'},
    })
  } catch (err) {
    return json(502, String(err), headers)
  }
})
