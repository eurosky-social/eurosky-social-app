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
 * otherwise.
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
const FYYD_URL = 'https://api.fyyd.de/0.2/search/podcast'
const SEARCH_COUNT = 25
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
export async function searchPodcastIndex(term, key, secret) {
  const url = new URL(PODCAST_INDEX_URL)
  url.searchParams.set('q', term)
  url.searchParams.set('max', String(SEARCH_COUNT))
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
      shows: await searchPodcastIndex(term, key, secret),
    }
  }
  return {source: 'fyyd', shows: await searchFyyd(term)}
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

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, {...CORS, 'Content-Type': type})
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
