/**
 * Local dev proxy for podcast feeds.
 *
 * Podcast feeds mostly send no CORS headers, so a web build cannot read them
 * from the browser. This zero-dependency proxy fetches the feed named in the
 * `url` query param and re-serves it with CORS headers. It applies the same
 * rules as the production edge script (./bunny/index.ts): feeds only, public
 * hosts only, and long feeds cut to their newest episodes. With `?search=`
 * it asks the podcast directory instead and returns the matching shows:
 * Podcast Index when PODCAST_INDEX_KEY and PODCAST_INDEX_SECRET are set, fyyd
 * otherwise. Only shows that Apple Podcasts lists are served or found (see
 * "Apple listing" below; REQUIRE_APPLE_LISTING=false turns that off).
 *
 * Usage:
 *   node services/podcasts/dev-proxy.mjs
 *   node --env-file=.env services/podcasts/dev-proxy.mjs   (with the key)
 *
 * A local web dev build finds it on its own (see src/features/podcasts/config.ts).
 * Otherwise point the app at it:
 *   EXPO_PUBLIC_PODCAST_PROXY_URL=http://localhost:8789
 *
 * Audio never goes through here: the player loads it from the publisher.
 */
import http from 'node:http'

const PORT = Number(process.env.PORT || 8789)
const MAX_REDIRECTS = 5
const MAX_BYTES = 16 * 1024 * 1024
const MAX_ITEMS = 150
const PODCAST_INDEX_URL = 'https://api.podcastindex.org/api/1.0/search/byterm'
const PODCAST_INDEX_FEED_URL =
  'https://api.podcastindex.org/api/1.0/podcasts/byfeedurl'
const APPLE_SEARCH_URL = 'https://itunes.apple.com/search'
const APPLE_LOOKUP_URL = 'https://itunes.apple.com/lookup'
const FYYD_URL = 'https://api.fyyd.de/0.2/search/podcast'
const SEARCH_COUNT = 25
/** Asked of the directory, to have enough left after unlisted shows go. */
const SEARCH_ASKED = 40
const USER_AGENT = 'mu-podcasts-dev-proxy/1.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type',
}

/** Public web hosts only: no IP literals, no local or single-label names, no odd ports. */
export function isPublicTarget(target) {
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
export function looksLikeFeed(text) {
  const head = text.slice(0, 4096).replace(/^﻿/, '').trimStart()
  return /^<(\?xml|rss|!--)/i.test(head) && /<rss[\s>]/i.test(head)
}

/**
 * Keep the newest `max` items. Long-running shows publish every episode they
 * ever made, megabytes of it, and the app shows only the newest.
 */
export function trimFeed(xml, max = MAX_ITEMS) {
  const re = /<\/item>/gi
  let count = 0
  let match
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
const counters = new Map()

/** Count one more for `key` in its minute. False once `max` is reached. */
export function allow(key, max, now = Date.now()) {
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
export function allowSearch(address, now = Date.now()) {
  // The address first, so that one busy address does not use up the rest.
  if (address && !allow(`search:${address}`, SEARCHES_PER_ADDRESS, now)) {
    return false
  }
  return allow('search', SEARCHES_PER_MINUTE, now)
}

/** One list shape for every directory: what the app draws. */
function collectShows(rows, read) {
  const seen = new Set()
  const shows = []
  for (const row of Array.isArray(rows) ? rows : []) {
    const show = row && typeof row === 'object' ? read(row) : null
    const feedUrl = typeof show?.feedUrl === 'string' ? show.feedUrl : ''
    const title = typeof show?.title === 'string' ? show.title.trim() : ''
    if (!/^https?:\/\//i.test(feedUrl) || !title || seen.has(feedUrl)) continue
    seen.add(feedUrl)
    const text = value =>
      typeof value === 'string' && value.trim() ? value.trim() : undefined
    shows.push({
      feedUrl,
      title,
      author: text(show.author),
      imageUrl: text(show.imageUrl),
      language: text(show.language),
    })
  }
  return shows
}

async function sha1Hex(text) {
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
export async function searchPodcastIndex(term, key, secret, env = {}) {
  const url = new URL(PODCAST_INDEX_URL)
  url.searchParams.set('q', term)
  url.searchParams.set('max', String(SEARCH_ASKED))
  const date = String(Math.floor(Date.now() / 1000))
  const res = await fetch(url, {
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
      row => row && !row.dead,
    ),
    env,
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
export async function searchFyyd(term) {
  const url = new URL(FYYD_URL)
  url.searchParams.set('term', term)
  url.searchParams.set('count', String(SEARCH_COUNT))
  const res = await fetch(url, {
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
 * and secret are set (PODCAST_INDEX_KEY, PODCAST_INDEX_SECRET); without them
 * the search falls back to fyyd. The directory is asked from here, so it sees
 * this service and the search words, never the listener.
 */
export async function searchDirectory(term, env = process.env) {
  const key = env.PODCAST_INDEX_KEY
  const secret = env.PODCAST_INDEX_SECRET
  if (key && secret) {
    return {
      source: 'podcastindex',
      shows: await searchPodcastIndex(term, key, secret, env),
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
const listings = new Map()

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

function tidyText(value) {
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

function sameText(a, b) {
  return tidyText(a) !== '' && tidyText(a) === tidyText(b)
}

/**
 * One title begins with the other, as when a feed adds its publisher's name
 * ("Show - Publisher") to the title Apple has. Too loose alone; used only
 * together with the same author.
 */
function startsAlike(a, b) {
  const x = tidyText(a)
  const y = tidyText(b)
  const [short, long] = x.length <= y.length ? [x, y] : [y, x]
  return short.length >= 6 && long.startsWith(short)
}

function tidyFeed(value) {
  return String(value ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase()
}

function sameFeed(a, b) {
  return tidyFeed(a) !== '' && tidyFeed(a) === tidyFeed(b)
}

/** An address from Apple, as one this service would fetch, or undefined. */
function appleAddress(value) {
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
export function showIdentity(xml) {
  const firstItem = xml.search(/<item[\s>]/i)
  const head = firstItem < 0 ? xml : xml.slice(0, firstItem)
  const text = name => {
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
export function isSameShow(result, identity) {
  const sameAuthor = sameText(result?.artistName, identity.author)
  if (sameText(result?.collectionName, identity.title)) {
    // A feed that names no author is matched on its title alone.
    return !identity.author || sameAuthor
  }
  return sameAuthor && startsAlike(result?.collectionName, identity.title)
}

/** The Apple id Podcast Index has for a feed's address, or 0. */
async function askPodcastIndex(feedUrl, key, secret) {
  const url = new URL(PODCAST_INDEX_FEED_URL)
  url.searchParams.set('url', feedUrl)
  const date = String(Math.floor(Date.now() / 1000))
  const res = await fetch(url, {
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

async function askAppleJson(url) {
  // Over budget counts as Apple not answering: see checkListing.
  if (!allow('apple', APPLE_PER_MINUTE)) throw new Error('Apple budget spent')
  const res = await fetch(url, {headers: {Accept: 'application/json'}})
  if (!res.ok) throw new Error(`Apple answered ${res.status}`)
  const body = await res.json()
  return Array.isArray(body?.results) ? body.results : []
}

/** The address Apple gives for a show id, or undefined if it gives none. */
async function appleAddressOf(id) {
  const url = new URL(APPLE_LOOKUP_URL)
  url.searchParams.set('id', String(id))
  const results = await askAppleJson(url)
  return appleAddress(results[0]?.feedUrl)
}

/**
 * Apple's search, asked by a show's title: the result with this very
 * address, else one with the same title and author.
 */
async function searchApple(feedUrl, identity) {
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

function remember(feedUrl, listing) {
  if (listings.size >= MAX_REMEMBERED) listings.clear()
  listings.set(feedUrl, {
    listing,
    until: Date.now() + REMEMBERED_FOR,
  })
  return listing
}

function recall(feedUrl) {
  const known = listings.get(feedUrl)
  return known && known.until > Date.now() ? known.listing : undefined
}

function handChecked(feedUrl, env) {
  const extra = String(env.ALLOWED_FEEDS ?? '')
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
export async function checkListing(feedUrl, identity, env) {
  if (env.REQUIRE_APPLE_LISTING === 'false') return {status: 'listed'}
  if (handChecked(feedUrl, env)) return {status: 'listed'}
  const known = recall(feedUrl)
  if (known) return known

  const key = env.PODCAST_INDEX_KEY
  const secret = env.PODCAST_INDEX_SECRET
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
async function keepListed(rows, env) {
  if (env.REQUIRE_APPLE_LISTING === 'false') return rows
  let asked = 0
  const checked = await Promise.all(
    rows.map(async row => {
      if (Number(row?.itunesId) > 0) return row
      if (typeof row?.url !== 'string' || typeof row.title !== 'string') {
        return null
      }
      if (handChecked(row.url, env)) return row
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
  return checked.filter(Boolean)
}

async function fetchFeed(target) {
  let current = target
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicTarget(current)) return null
    const res = await fetch(current, {
      redirect: 'manual',
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.8',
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

function send(res, status, body, type = 'application/json', extra = {}) {
  res.writeHead(status, {...CORS, 'Content-Type': type, ...extra})
  res.end(type === 'application/json' ? JSON.stringify(body) : body)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS)
    res.end()
    return
  }
  if (req.method !== 'GET') return send(res, 405, {error: 'GET only'})

  const incoming = new URL(req.url, `http://localhost:${PORT}`)

  const search = incoming.searchParams.get('search')
  if (search !== null) {
    const term = search.trim().slice(0, 100)
    if (term.length < 2) return send(res, 400, {error: 'Search too short'})
    if (!allowSearch(req.socket.remoteAddress || '')) {
      return send(res, 429, {error: 'Too many searches'}, undefined, {
        'Retry-After': RETRY_AFTER,
      })
    }
    try {
      return send(res, 200, await searchDirectory(term))
    } catch (err) {
      return send(res, 502, {error: String(err)})
    }
  }

  let target
  try {
    target = new URL(incoming.searchParams.get('url') || '')
  } catch {
    return send(res, 400, {error: 'Missing or invalid url param'})
  }
  if (!isPublicTarget(target))
    return send(res, 403, {error: 'Host not allowed'})

  try {
    const upstream = await fetchFeed(target)
    if (!upstream) return send(res, 403, {error: 'Host not allowed'})
    if (!upstream.ok) {
      return send(res, upstream.status, {
        error: `Feed answered ${upstream.status}`,
      })
    }
    const length = Number(upstream.headers.get('content-length') || 0)
    if (length > MAX_BYTES) return send(res, 413, {error: 'Feed too large'})
    const text = await upstream.text()
    if (text.length > MAX_BYTES)
      return send(res, 413, {error: 'Feed too large'})
    if (!looksLikeFeed(text)) return send(res, 415, {error: 'Not a feed'})
    const listing = await checkListing(
      target.toString(),
      showIdentity(text),
      process.env,
    )
    if (listing.status === 'moved') {
      return send(res, 409, {error: 'Show moved', canonical: listing.url})
    }
    if (listing.status === 'unlisted') {
      return send(res, 403, {error: 'Show not listed'})
    }
    if (listing.status === 'unknown') {
      return send(
        res,
        503,
        {error: 'Listing could not be checked'},
        undefined,
        {
          'Retry-After': RETRY_AFTER,
        },
      )
    }
    send(res, 200, trimFeed(text), 'application/xml; charset=utf-8')
  } catch (err) {
    send(res, 502, {error: String(err)})
  }
})

// Imported by a test or another script: export the helpers without listening.
if (import.meta.url === `file://${process.argv[1]}`) {
  server.listen(PORT, () => {
    console.log(`podcast feed dev proxy on http://localhost:${PORT}`)
  })
}
