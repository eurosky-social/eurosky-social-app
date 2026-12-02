import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'
import {type QueryClient, useQuery, useQueryClient} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {TILES_INDEX_URL} from './constants'
import {canonicalTileUri} from './detect'
import {fetchIsTrustedTileAuthor} from './permissions'

/**
 * The tiles there are to find, beyond the ones an account has installed:
 * what the Apps tab searches, and where its trending tiles come from. Both
 * are read from the tile index (`TILES_INDEX_URL`, appmosphe.re), which
 * follows the network for `ing.dasl.masl` records.
 *
 * The index says what exists; it does not decide what runs. A tile found
 * here opens on its own page, where the same checks apply as anywhere: its
 * author has to be one of our verified accounts, and the record is read
 * afresh from its author's PDS. What the index answers is taken as text to
 * show and nothing more.
 */
export type CatalogueTile = {
  /** The tile's at-URI, its repo a DID. */
  uri: AtUriString
  did: string
  rkey: string
  name: string
  description: string
  /** The icon as the index serves it, if the tile has one. */
  icon?: string
  /** Likes the index has counted for it. */
  likeCount: number
  /** When the tile was published, as an ISO date; empty when unknown. */
  createdAt: string
  author: {
    did: string
    handle?: string
    displayName?: string
    avatar?: string
  }
}

const RKEY = /^[A-Za-z0-9._:~-]{1,512}$/
const DID = /^did:[a-z]+:[A-Za-z0-9._:%-]{1,256}$/

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/** An https URL, or nothing: what an image may be loaded from. */
function httpsUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    return new URL(value).protocol === 'https:' ? value : undefined
  } catch {
    return undefined
  }
}

/** One tile out of the index's answer; undefined for anything malformed. */
export function parseCatalogueTile(value: unknown): CatalogueTile | undefined {
  if (!value || typeof value !== 'object') return undefined
  const v = value as Record<string, unknown>
  const did = text(v.did, 300)
  const rkey = text(v.rkey, 600)
  if (!DID.test(did) || !RKEY.test(rkey)) return undefined
  const author =
    v.author && typeof v.author === 'object'
      ? (v.author as Record<string, unknown>)
      : {}
  const likes = Number(v.likeCount)
  return {
    uri: canonicalTileUri(did, rkey),
    did,
    rkey,
    name: text(v.name, 120),
    description: text(v.description, 400),
    icon: httpsUrl(v.icon),
    likeCount: Number.isFinite(likes) && likes > 0 ? Math.floor(likes) : 0,
    createdAt: text(v.createdAt, 40),
    author: {
      did,
      handle: text(author.handle ?? v.handle, 260) || undefined,
      displayName: text(author.displayName, 120) || undefined,
      avatar: httpsUrl(author.avatar),
    },
  }
}

/** The tiles in an answer of the index, each once, malformed ones dropped. */
export function parseCatalogueTiles(body: unknown): CatalogueTile[] {
  const list =
    body && typeof body === 'object'
      ? (body as {tiles?: unknown}).tiles
      : undefined
  if (!Array.isArray(list)) return []
  const seen = new Set<string>()
  const tiles: CatalogueTile[] = []
  for (const item of list) {
    const tile = parseCatalogueTile(item)
    if (!tile || seen.has(tile.uri)) continue
    seen.add(tile.uri)
    tiles.push(tile)
  }
  return tiles
}

/**
 * The order of the trending list: the most liked first, and among tiles
 * liked as much, the newest. Likes are the only measure of interest the
 * index has for now, and most tiles have none, so in practice this is the
 * liked ones followed by the latest.
 */
export function rankTrending(tiles: CatalogueTile[]): CatalogueTile[] {
  return [...tiles].sort(
    (x, y) =>
      y.likeCount - x.likeCount || y.createdAt.localeCompare(x.createdAt),
  )
}

async function getIndex(
  path: string,
  params: Record<string, string>,
): Promise<unknown> {
  const url = new URL(path, TILES_INDEX_URL)
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value)
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10e3)
  try {
    const res = await fetch(url.toString(), {signal: controller.signal})
    if (!res.ok) throw new Error(`${res.status} from the tile index`)
    return (await res.json()) as unknown
  } finally {
    clearTimeout(timeout)
  }
}

/** The shortest search worth sending. */
export const MIN_SEARCH_LENGTH = 2

/** Tiles matching a search: name, description, categories, author. */
export async function searchTiles(query: string): Promise<CatalogueTile[]> {
  return parseCatalogueTiles(await getIndex('/api/search', {q: query}))
}

/** How many of the latest tiles the trending list is drawn from, and its length. */
const TRENDING_POOL = 60
const TRENDING_LENGTH = 12

/**
 * The trending tiles: the latest the index has, ranked (`rankTrending`),
 * and only those that would play here, which is to say by an author one of
 * our verified accounts. An author's verdict is the cached one the rest of
 * the app uses; a tile is checked again, afresh, when it is opened.
 */
export async function fetchTrendingTiles(
  queryClient: QueryClient,
  appviewClient: Client,
): Promise<CatalogueTile[]> {
  const pool = parseCatalogueTiles(
    await getIndex('/api/feed', {limit: String(TRENDING_POOL)}),
  )
  const authors = [...new Set(pool.map(tile => tile.did))]
  const trusted = new Set<string>()
  // A few at a time: each verdict is a request of its own.
  for (let i = 0; i < authors.length; i += 8) {
    await Promise.all(
      authors.slice(i, i + 8).map(async did => {
        if (await fetchIsTrustedTileAuthor(queryClient, appviewClient, did)) {
          trusted.add(did)
        }
      }),
    )
  }
  return rankTrending(pool.filter(tile => trusted.has(tile.did))).slice(
    0,
    TRENDING_LENGTH,
  )
}

export function useTileSearchQuery(query: string) {
  const q = query.trim()
  return useQuery({
    queryKey: createQueryKey('tile-search', {q}),
    queryFn: () => searchTiles(q),
    enabled: !!TILES_INDEX_URL && q.length >= MIN_SEARCH_LENGTH,
    staleTime: STALE.MINUTES.FIVE,
  })
}

export function useTrendingTilesQuery() {
  const queryClient = useQueryClient()
  const appviewClient = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-trending', {index: TILES_INDEX_URL}),
    queryFn: () => fetchTrendingTiles(queryClient, appviewClient),
    enabled: !!TILES_INDEX_URL,
    staleTime: STALE.MINUTES.THIRTY,
  })
}
