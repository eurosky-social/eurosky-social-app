import {MAX_EPISODES} from './config'
import {type PodcastEpisode, type PodcastFeed, type PodcastShow} from './types'

/**
 * A small podcast RSS reader. React Native has no DOMParser and the app ships
 * no XML library, so this pulls the fields the player needs with tolerant
 * matching, the way the news feature reads article feeds. An item it cannot
 * read is skipped. Throws only when the text is not a podcast feed at all.
 */
export function parsePodcastFeed(
  xml: string,
  feedUrl: string,
  {maxEpisodes = MAX_EPISODES}: {maxEpisodes?: number} = {},
): PodcastFeed {
  const firstItem = xml.search(/<item[\s>]/i)
  const channel = firstItem === -1 ? xml : xml.slice(0, firstItem)
  if (!/<(rss|channel)[\s>]/i.test(channel)) {
    throw new NotAPodcastFeedError()
  }

  const show: PodcastShow = {
    feedUrl,
    title: clean(tag(channel, 'title')) || hostOf(feedUrl),
    author:
      clean(tag(channel, 'itunes:author')) ||
      clean(tag(channel, 'copyright')) ||
      undefined,
    description:
      stripHtml(
        tag(channel, 'description') || tag(channel, 'itunes:summary'),
      ) || undefined,
    imageUrl: channelImage(channel, feedUrl),
    link: absoluteUrl(clean(tag(channel, 'link')), feedUrl),
    language: clean(tag(channel, 'language')) || undefined,
  }

  const episodes: PodcastEpisode[] = []
  const seen = new Set<string>()
  /*
   * Walked one item at a time rather than matched all at once: long-running
   * shows carry thousands of items and megabytes of text, and only the newest
   * are shown.
   */
  const itemRe = /<item[\s>][\s\S]*?<\/item>/gi
  let match: RegExpExecArray | null
  while (episodes.length < maxEpisodes && (match = itemRe.exec(xml))) {
    const episode = parseItem(match[0], feedUrl)
    if (!episode || seen.has(episode.id)) continue
    seen.add(episode.id)
    episodes.push(episode)
  }

  if (firstItem !== -1 && episodes.length === 0 && !/<enclosure\b/i.test(xml)) {
    // An article feed: it has items, and none of them carries audio or video.
    throw new NotAPodcastFeedError()
  }

  return {show, episodes}
}

export class NotAPodcastFeedError extends Error {
  constructor() {
    super('Not a podcast feed')
    this.name = 'NotAPodcastFeedError'
  }
}

function parseItem(block: string, feedUrl: string): PodcastEpisode | undefined {
  const enclosure = mediaEnclosure(block)
  if (!enclosure) return undefined
  const audioUrl = absoluteUrl(enclosure.url, feedUrl)
  if (!audioUrl) return undefined

  const title = clean(tag(block, 'title') || tag(block, 'itunes:title'))
  if (!title) return undefined

  const image = block.match(/<itunes:image\b[^>]*href=["']([^"']+)["']/i)

  return {
    id: clean(tag(block, 'guid')) || audioUrl,
    feedUrl,
    title,
    audioUrl,
    mimeType: enclosure.type,
    video: enclosure.video || undefined,
    publishedAt: toIso(clean(tag(block, 'pubDate') || tag(block, 'dc:date'))),
    duration: parseDuration(clean(tag(block, 'itunes:duration'))),
    description:
      stripHtml(
        tag(block, 'description') ||
          tag(block, 'itunes:summary') ||
          tag(block, 'content:encoded'),
      ) || undefined,
    imageUrl: image
      ? absoluteUrl(decodeEntities(image[1]), feedUrl)
      : undefined,
  }
}

/**
 * The item's media file. Feeds may attach other files (a PDF, a cover image),
 * so a typed audio or video enclosure wins, audio first when an item offers
 * both, then an untyped one whose address looks like media.
 */
function mediaEnclosure(
  block: string,
): {url: string; type?: string; video?: boolean} | undefined {
  let video: {url: string; type?: string; video?: boolean} | undefined
  let fallback: {url: string; type?: string; video?: boolean} | undefined
  for (const raw of block.match(/<enclosure\b[^>]*>/gi) ?? []) {
    const url = attr(raw, 'url')
    if (!url) continue
    const type = attr(raw, 'type')?.toLowerCase()
    if (type?.startsWith('audio/')) return {url, type}
    if (type?.startsWith('video/')) {
      video ??= {url, type, video: true}
    } else if (!type && !fallback) {
      if (/\.(mp3|m4a|aac|ogg|oga|opus|wav)(\?|$)/i.test(url)) {
        fallback = {url}
      } else if (/\.(mp4|m4v|mov|webm)(\?|$)/i.test(url)) {
        fallback = {url, video: true}
      }
    }
  }
  return video ?? fallback
}

function channelImage(channel: string, feedUrl: string): string | undefined {
  const itunes = channel.match(/<itunes:image\b[^>]*href=["']([^"']+)["']/i)
  if (itunes) return absoluteUrl(decodeEntities(itunes[1]), feedUrl)
  const image = tag(channel, 'image')
  const url = image ? clean(tag(image, 'url')) : ''
  return url ? absoluteUrl(url, feedUrl) : undefined
}

/**
 * `itunes:duration` in seconds. Feeds write it as seconds (`1873`), as
 * `MM:SS`, or as `HH:MM:SS`.
 */
export function parseDuration(value: string): number | undefined {
  if (!value) return undefined
  const parts = value.trim().split(':')
  if (parts.length > 3 || parts.some(p => !/^\d+(\.\d+)?$/.test(p))) {
    return undefined
  }
  const seconds = parts.reduce((total, part) => total * 60 + Number(part), 0)
  return seconds > 0 ? Math.round(seconds) : undefined
}

/**
 * Feed addresses out of an OPML file, the format podcast apps export a
 * listener's shows in.
 */
export function parseOpml(xml: string): {feedUrl: string; title?: string}[] {
  const found: {feedUrl: string; title?: string}[] = []
  const seen = new Set<string>()
  for (const raw of xml.match(/<outline\b[^>]*>/gi) ?? []) {
    const feedUrl = normalizeFeedUrl(attr(raw, 'xmlUrl') ?? '')
    if (!feedUrl || seen.has(feedUrl)) continue
    seen.add(feedUrl)
    found.push({feedUrl, title: attr(raw, 'title') || attr(raw, 'text')})
  }
  return found
}

/**
 * What someone typed or pasted, as a feed address: trimmed, `https://` added
 * when no scheme was given, `feed:` and `podcast:` schemes read as https.
 * Undefined when it is not a web address.
 */
export function normalizeFeedUrl(input: string): string | undefined {
  let value = input.trim()
  if (!value) return undefined
  value = value.replace(/^(feed|podcast|pcast|itpc):\/\//i, 'https://')
  value = value.replace(/^feed:(?=https?:)/i, '')
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    if (!url.hostname.includes('.')) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

/** Inner text of the first `<name>...</name>`, not yet entity-decoded. */
function tag(block: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = block.match(
    new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i'),
  )
  return m ? m[1].trim() : ''
}

function attr(element: string, name: string): string | undefined {
  const m = element.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i'))
  const value = m ? (m[1] ?? m[2]) : undefined
  return value ? decodeEntities(value).trim() : undefined
}

function unwrapCdata(value: string): string {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
}

function clean(value: string): string {
  const cdata = /<!\[CDATA\[/.test(value)
  const text = unwrapCdata(value)
  // CDATA is literal text; outside it, entities are encoded once.
  return (cdata ? text : decodeEntities(text)).replace(/\s+/g, ' ').trim()
}

function stripHtml(value: string): string {
  /*
   * Decode first: feeds entity-encode their markup (`&lt;p&gt;`), so tags
   * only become strippable after decoding. Decode again after, for the
   * entities that were inside that markup (`&amp;nbsp;`).
   */
  const text = decodeEntities(unwrapCdata(value))
    .replace(/<(br|\/p|\/div|\/li)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
  return decodeEntities(text)
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** `&eacute;` and its kin: a letter and the mark to put on it. */
const COMBINING_MARKS: Record<string, string> = {
  acute: '\u0301',
  grave: '\u0300',
  uml: '\u0308',
  circ: '\u0302',
  tilde: '\u0303',
  cedil: '\u0327',
  ring: '\u030a',
}

const NAMED_ENTITIES: Record<string, string> = {
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (m: string, hex: string) =>
      codePoint(parseInt(hex, 16), m),
    )
    .replace(/&#(\d+);/g, (m: string, dec: string) =>
      codePoint(parseInt(dec, 10), m),
    )
    .replace(
      /&([a-z])(acute|grave|uml|circ|tilde|cedil|ring);/gi,
      (_: string, letter: string, mark: string) =>
        (letter + COMBINING_MARKS[mark.toLowerCase()]).normalize('NFC'),
    )
    .replace(
      /&([a-z]+);/gi,
      (m: string, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? m,
    )
    .replace(/&amp;/g, '&')
}

function codePoint(code: number, fallback: string): string {
  try {
    return String.fromCodePoint(code)
  } catch {
    return fallback
  }
}

function toIso(rawDate: string): string | undefined {
  if (!rawDate) return undefined
  const ms = Date.parse(rawDate)
  return Number.isNaN(ms) ? undefined : new Date(ms).toISOString()
}

/**
 * A web address resolved against the feed's. Plain http is read as https: a
 * web build cannot load it from a secure page and iOS refuses it outright,
 * while the hosts that still write http in their feeds serve both.
 */
function absoluteUrl(value: string, base: string): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value, base)
    if (url.protocol === 'http:') url.protocol = 'https:'
    return url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
