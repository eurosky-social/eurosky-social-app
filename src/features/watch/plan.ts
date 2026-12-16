import {isReadable} from '#/features/stories/language'
import {type WatchVideo} from './videos'

/**
 * Watch is a video front page that ends: a lead, then shelves in a fixed
 * order, each video once on the page, in the first shelf that wants it.
 * Mostly shared, gently tuned: the publications the reader follows, their
 * places (through the publication's country) and their languages lift a
 * video; Trending is the same for everyone. Languages are also a filter:
 * a video in a language the reader does not read is left out.
 *
 * HOOK(topics, EUR-804): topics do not shape Watch until video carries topic
 * tags (EUR-580).
 */

export const WATCH_SHELVES = [
  'trending',
  'publications',
  'shorts',
  'place',
  'latest',
] as const
export type WatchShelfId = (typeof WATCH_SHELVES)[number]

export function isWatchShelf(value: unknown): value is WatchShelfId {
  return WATCH_SHELVES.includes(value as WatchShelfId)
}

/** Videos a shelf shows before “See all”. */
export const SHELF_VIDEOS = 8
/** Shorts the shorts shelf shows before “See all”. */
export const SHELF_SHORTS = 10

const HOUR = 60 * 60 * 1000
/** Trending looks back a day. */
const TRENDING_WINDOW = 24 * HOUR
/** Every other shelf, and the lead, looks back a week. */
const FRESH_WINDOW = 7 * 24 * HOUR

/** What Watch knows about the reader. */
export type WatchReader = {
  /** Publications the reader follows, by DID. */
  followed: ReadonlySet<string>
  /** Home country, ISO 3166-1 alpha-2, lower case. */
  home?: string
  /** Every other country the reader follows. */
  places: readonly string[]
  /** News languages, base codes (`en`). */
  languages: readonly string[]
  /** A publication's country and language, by DID. */
  publication: (did: string) => {country?: string; language?: string} | null
  /** Publications the reader unticked in Mu Social, by DID: never shown. */
  excluded?: ReadonlySet<string>
}

export type WatchShelf<T extends WatchVideo> = {
  id: WatchShelfId
  /** What the shelf shows on Watch: de-duplicated and capped. */
  videos: T[]
  /** Everything the shelf would show, for its See all page. */
  all: T[]
}

export type WatchPlan<T extends WatchVideo> = {
  lead: T | null
  /** Shelves with something in them, in order. */
  shelves: WatchShelf<T>[]
  /** Landscape videos by the reader's ranking, for Today. */
  ranked: T[]
  /** The reader follows no publications: offer to follow some. */
  suggestFollows: boolean
}

function age(video: WatchVideo, now: number) {
  return now - Date.parse(video.at)
}

/** Likes, reposts, replies and quotes; sharing and replying count double. */
export function engagement(video: WatchVideo) {
  return video.likes + 2 * video.reposts + 2 * video.replies + video.quotes
}

/**
 * Trending: engagement over the last day, weighted to recent so a video an
 * hour old with 50 likes beats one twenty hours old with 100. Zero outside
 * the window or without engagement.
 */
export function trendScore(video: WatchVideo, now: number) {
  const ms = age(video, now)
  if (ms < 0 || ms > TRENDING_WINDOW) return 0
  const hours = ms / HOUR
  return engagement(video) / Math.pow(hours + 2, 1.5)
}

/** How much the reader's choices lift a video: followed > place > language. */
export function readerScore(video: WatchVideo, reader: WatchReader) {
  const publication = reader.publication(video.did)
  const country = publication?.country?.toLowerCase()
  const language = video.language ?? publication?.language?.toLowerCase()
  return (
    (reader.followed.has(video.did) ? 4 : 0) +
    (country && country === reader.home
      ? 2
      : country && reader.places.includes(country)
        ? 1.5
        : 0) +
    (language && reader.languages.includes(language) ? 1 : 0)
  )
}

/**
 * Whether the reader can follow a video: its post's language, else its
 * publication's, is one of theirs. A video with neither stays, since the
 * tags are only a loose guide and a video may need few words. Never one from
 * a publication the reader unticked in Mu Social.
 */
export function isWatchable(video: WatchVideo, reader: WatchReader) {
  if (reader.excluded?.has(video.did)) return false
  const language = video.language ?? reader.publication(video.did)?.language
  return !language || isReadable(language, reader.languages)
}

function newestFirst<T extends WatchVideo>(a: T, b: T) {
  return Date.parse(b.at) - Date.parse(a.at)
}

/**
 * The reader's ranking: their choices first, lifted by up to two points of
 * trending, newest first among equals. Within the week.
 */
export function rankForReader<T extends WatchVideo>(
  videos: readonly T[],
  reader: WatchReader,
  now: number,
): T[] {
  const fresh = videos.filter(v => age(v, now) <= FRESH_WINDOW)
  const top = Math.max(0, ...fresh.map(v => trendScore(v, now)))
  const key = (v: T) =>
    readerScore(v, reader) + (top > 0 ? (2 * trendScore(v, now)) / top : 0)
  return fresh
    .map(video => ({video, key: key(video)}))
    .sort((x, y) => y.key - x.key || newestFirst(x.video, y.video))
    .map(entry => entry.video)
}

/** Each video once, by URI, keeping the first. */
function unique<T extends WatchVideo>(videos: readonly T[]) {
  const seen = new Set<string>()
  return videos.filter(v => !seen.has(v.uri) && !!seen.add(v.uri))
}

/** Plans the Watch page for one reader at one moment. */
export function planWatch<T extends WatchVideo>(
  input: readonly T[],
  reader: WatchReader,
  now: number,
): WatchPlan<T> {
  const videos = unique(input).filter(v => isWatchable(v, reader))
  const landscape = videos.filter(v => v.kind === 'video')
  const fresh = (v: T) => age(v, now) <= FRESH_WINDOW
  const ranked = rankForReader(landscape, reader, now)
  const lead = ranked[0] ?? null

  const countries = [...(reader.home ? [reader.home] : []), ...reader.places]
  const all: Record<WatchShelfId, T[]> = {
    trending: landscape
      .map(video => ({video, score: trendScore(video, now)}))
      .filter(entry => entry.score > 0)
      .sort((x, y) => y.score - x.score)
      .map(entry => entry.video),
    publications: landscape
      .filter(v => fresh(v) && reader.followed.has(v.did))
      .sort(newestFirst),
    shorts: rankForReader(
      videos.filter(v => v.kind === 'short'),
      reader,
      now,
    ),
    place: countries.length
      ? ranked.filter(v => {
          const country = reader.publication(v.did)?.country?.toLowerCase()
          return !!country && countries.includes(country)
        })
      : [],
    latest: [...landscape].sort(newestFirst),
  }

  const used = new Set<string>(lead ? [lead.uri] : [])
  const shelves: WatchShelf<T>[] = []
  for (const id of WATCH_SHELVES) {
    const cap = id === 'shorts' ? SHELF_SHORTS : SHELF_VIDEOS
    const shown = all[id].filter(v => !used.has(v.uri)).slice(0, cap)
    for (const v of shown) used.add(v.uri)
    if (shown.length > 0) shelves.push({id, videos: shown, all: all[id]})
  }

  return {
    lead,
    shelves,
    ranked,
    suggestFollows: reader.followed.size === 0,
  }
}
