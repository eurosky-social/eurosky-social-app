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
 * otherwise. A POST with `?anchor` makes sure an episode has the post its
 * comments reply to (see "Episode anchors" below).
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
const FYYD_URL = 'https://api.fyyd.de/0.2/search/podcast'
const SEARCH_COUNT = 25
const USER_AGENT = 'mu-podcasts-dev-proxy/1.0'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

function hashPair(text) {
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

function base32(value, length) {
  let out = ''
  let rest = value
  for (let i = 0; i < length; i++) {
    out = TID_CHARS[rest % 32] + out
    rest = Math.floor(rest / 32)
  }
  return out
}

export function episodeAnchorRkey(feedUrl, episodeId) {
  const [h1, h2] = hashPair(`${feedUrl}\n${episodeId}`)
  const micros = TID_BASE_MICROS + (h1 % 8192) * 4294967296 + h2
  const clockId = (h1 >>> 13) & 1023
  return base32(micros, 11) + base32(clockId, 2)
}

/** Feed text as a reader would see it: no CDATA wrapper, entities, or runs of space. */
function plainText(value) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16) || 32),
    )
    .replace(/&#(\d+);/g, (_, dec) =>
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

function tagText(block, name) {
  const m = block.match(
    new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'),
  )
  return m ? plainText(m[1]) : ''
}

function secureUrl(value, base) {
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
export function findEpisode(xml, feedUrl, id) {
  const firstItem = xml.search(/<item[\s>]/i)
  const showTitle = tagText(
    firstItem < 0 ? xml : xml.slice(0, firstItem),
    'title',
  )
  const wanted = plainText(id)
  const items = /<item[\s>][\s\S]*?<\/item>/gi
  let match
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

function clip(text, max) {
  const chars = Array.from(text)
  return chars.length <= max ? text : chars.slice(0, max - 1).join('') + '…'
}

/** The post an episode's comments reply to. */
export function buildAnchorRecord({
  feedUrl,
  id,
  title,
  showTitle,
  appUrl,
  now,
}) {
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
let anchorSession = null

async function signIn(config) {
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
  anchorSession = {did: body.did, accessJwt: body.accessJwt}
  return anchorSession
}

async function readAnchor(config, did, rkey) {
  const url = new URL(`${config.pdsUrl}/xrpc/com.atproto.repo.getRecord`)
  url.searchParams.set('repo', did)
  url.searchParams.set('collection', POST_COLLECTION)
  url.searchParams.set('rkey', rkey)
  const res = await fetch(url)
  if (!res.ok) return null
  const body = await res.json()
  return typeof body?.uri === 'string' ? {uri: body.uri, cid: body.cid} : null
}

async function writeAnchor(config, session, rkey, record) {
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
async function isListedFeed(feedUrl, key, secret) {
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
export async function ensureAnchor({feedUrl, id}, env) {
  const config = {
    identifier: env.ANCHOR_IDENTIFIER,
    password: env.ANCHOR_APP_PASSWORD,
    pdsUrl: (env.ANCHOR_PDS_URL || 'https://eurosky.social').replace(/\/$/, ''),
    appUrl: (env.PUBLIC_APP_URL || 'https://mu.social').replace(/\/$/, ''),
  }
  if (!config.identifier || !config.password) {
    return {status: 503, body: {error: 'Episode comments are not set up'}}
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
  let target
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

  const key = env.PODCAST_INDEX_KEY
  const secret = env.PODCAST_INDEX_SECRET
  if (key && secret) {
    if (!(await isListedFeed(feedUrl, key, secret))) {
      return {status: 403, body: {error: 'Show not listed'}}
    }
  } else if (env.ANCHOR_ALLOW_UNLISTED !== 'true') {
    return {status: 503, body: {error: 'Episode comments are not set up'}}
  }

  const upstream = await fetchFeed(target)
  if (!upstream || !upstream.ok) {
    return {status: 502, body: {error: 'Feed could not be read'}}
  }
  const xml = await upstream.text()
  if (xml.length > MAX_BYTES || !looksLikeFeed(xml)) {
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
  const incoming = new URL(req.url, `http://localhost:${PORT}`)

  if (req.method === 'POST' && incoming.searchParams.has('anchor')) {
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 8192) return send(res, 413, {error: 'Too large'})
      }
      const result = await ensureAnchor(JSON.parse(raw || '{}'), process.env)
      return send(res, result.status, result.body)
    } catch (err) {
      return send(res, 502, {error: String(err)})
    }
  }
  if (req.method !== 'GET') return send(res, 405, {error: 'GET only'})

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
