import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'
import {type QueryClient, useQuery, useQueryClient} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {app} from '#/lexicons'
import {TILES_AVAILABLE} from './availability'
import {TILES_BLOB_URL} from './constants'
import {parseTileUri} from './detect'
import {fetchIsTrustedTileAuthor} from './permissions'
import {getTileCard} from './record'

/**
 * The tiles there are to find, beyond the ones an account has installed:
 * what the Apps tab searches, and where its trending tiles come from.
 *
 * Both are read from posts, and from nothing else. A tile post's card links
 * through the tiles host (`tileCardLink`), so the app view's post search,
 * asked for posts that link to that host, answers with the tile posts there
 * are: each carries the pointer to its tile, the name and description the
 * tile had when it was posted, and how the post has fared. A tile is known
 * here because someone posted it, and it trends because those posts are
 * liked, reposted, quoted and answered.
 *
 * Only tiles by verified authors are listed, as only those run. A tile
 * found here opens on its own page, where the usual checks apply afresh.
 */
export type CatalogueTile = {
  /** The tile's at-URI, its repo a DID. */
  uri: AtUriString
  did: string
  rkey: string
  /** The name and description on the card of its best-faring post. */
  title: string
  description: string
  /** How many posts carry it, among those looked at. */
  posts: number
  /** Likes, reposts, quotes and replies, over those posts. */
  score: number
  /** When it was last posted, as an ISO date. */
  latest: string
  /** What a search is matched against, in lower case. */
  text: string
}

type PostView = app.bsky.feed.defs.PostView

/**
 * The host tile cards link through, which is what marks a post as a tile
 * post for the search. Empty when there is no tiles host: cards then link to
 * the app itself, like any other link to it, and there is nothing to find
 * tile posts by, so the Apps tab has neither search nor trending.
 */
export const TILE_POSTS_DOMAIN: string = (() => {
  try {
    return TILES_BLOB_URL ? new URL(TILES_BLOB_URL).hostname : ''
  } catch {
    return ''
  }
})()

function engagement(post: PostView): number {
  return (
    (post.likeCount ?? 0) +
    (post.repostCount ?? 0) +
    (post.quoteCount ?? 0) +
    (post.replyCount ?? 0)
  )
}

/**
 * The tiles a set of posts carries, each once: the one whose posts have
 * fared best first, and among equals the one posted last.
 */
export function tilesFromPosts(posts: PostView[]): CatalogueTile[] {
  const tiles = new Map<string, CatalogueTile & {best: number}>()
  for (const post of posts) {
    const card = getTileCard(post)
    const parsed = card ? parseTileUri(card.ref.uri) : undefined
    if (!card || !parsed) continue
    const score = engagement(post)
    const said = `${card.title} ${card.description} ${card.text}`.toLowerCase()
    const known = tiles.get(card.ref.uri)
    if (!known) {
      tiles.set(card.ref.uri, {
        uri: card.ref.uri,
        did: parsed.repo,
        rkey: parsed.rkey,
        title: card.title,
        description: card.description,
        posts: 1,
        score,
        latest: post.indexedAt,
        text: said,
        best: score,
      })
      continue
    }
    known.posts++
    known.score += score
    known.text += ` ${said}`
    if (post.indexedAt > known.latest) known.latest = post.indexedAt
    // The card of the post that fared best names the tile.
    if (score > known.best && card.title) {
      known.best = score
      known.title = card.title
      known.description = card.description
    }
  }
  return [...tiles.values()]
    .map(({best: _best, ...tile}) => tile)
    .sort((x, y) => y.score - x.score || y.latest.localeCompare(x.latest))
}

/** How far back a post counts towards what is trending, and how many tiles are shown. */
const TRENDING_DAYS = 7
const TRENDING_LENGTH = 12

/** The tiles whose posts of the last week have fared best. */
export function trendingTiles(
  posts: PostView[],
  now: number = Date.now(),
): CatalogueTile[] {
  const since = new Date(now - TRENDING_DAYS * 24 * 3600e3).toISOString()
  return tilesFromPosts(posts.filter(post => post.indexedAt >= since)).slice(
    0,
    TRENDING_LENGTH,
  )
}

/** The shortest search worth running. */
export const MIN_SEARCH_LENGTH = 2

/** The tiles that have every word of a search in their name, description or posts. */
export function searchCatalogue(
  tiles: CatalogueTile[],
  query: string,
): CatalogueTile[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  return tiles.filter(tile => words.every(word => tile.text.includes(word)))
}

/** Tile posts, by the app view's search: those linking through the tiles host. */
async function fetchTilePosts(
  client: Client,
  params: {q: string; sort: 'top' | 'latest'; pages: number},
): Promise<PostView[]> {
  const posts: PostView[] = []
  let cursor: string | undefined
  for (let page = 0; page < params.pages; page++) {
    const data = await client.call(app.bsky.feed.searchPosts, {
      q: params.q,
      domain: TILE_POSTS_DOMAIN,
      sort: params.sort,
      limit: 100,
      cursor,
    })
    posts.push(...data.posts)
    cursor = data.cursor
    if (!cursor || data.posts.length === 0) break
  }
  return posts
}

/** Keeps the posts whose tile is by a verified author; the verdicts are the app's cached ones. */
async function trustedTilePosts(
  queryClient: QueryClient,
  client: Client,
  posts: PostView[],
): Promise<PostView[]> {
  const author = (post: PostView) => {
    const card = getTileCard(post)
    return card ? parseTileUri(card.ref.uri)?.repo : undefined
  }
  const authors = [
    ...new Set(posts.map(author).filter((d): d is string => !!d)),
  ]
  const trusted = new Set<string>()
  // A few at a time: each verdict is a request of its own.
  for (let i = 0; i < authors.length; i += 8) {
    await Promise.all(
      authors.slice(i, i + 8).map(async did => {
        if (await fetchIsTrustedTileAuthor(queryClient, client, did)) {
          trusted.add(did)
        }
      }),
    )
  }
  return posts.filter(post => {
    const did = author(post)
    return !!did && trusted.has(did)
  })
}

function uniquePosts(posts: PostView[]): PostView[] {
  const seen = new Set<string>()
  return posts.filter(post => !seen.has(post.uri) && !!seen.add(post.uri))
}

/**
 * The tile posts there are to go by: the best-faring and the latest, a few
 * hundred at most. Trending and search are both worked out from these.
 */
export async function fetchTileCatalogue(
  queryClient: QueryClient,
  client: Client,
): Promise<{tiles: CatalogueTile[]; trending: CatalogueTile[]}> {
  const [top, latest] = await Promise.all([
    fetchTilePosts(client, {q: '*', sort: 'top', pages: 2}),
    fetchTilePosts(client, {q: '*', sort: 'latest', pages: 1}),
  ])
  const posts = await trustedTilePosts(
    queryClient,
    client,
    uniquePosts([...top, ...latest]),
  )
  return {tiles: tilesFromPosts(posts), trending: trendingTiles(posts)}
}

export function useTileCatalogueQuery() {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-catalogue', {domain: TILE_POSTS_DOMAIN}),
    queryFn: () => fetchTileCatalogue(queryClient, client),
    enabled: TILES_AVAILABLE && !!TILE_POSTS_DOMAIN,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * Tiles matching a search. First those of the catalogue that match by name,
 * description or what was said of them; then whatever the app view's own
 * search of tile posts adds, which reaches posts the catalogue did not hold.
 */
export function useTileSearchQuery(query: string) {
  const q = query.trim()
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  const catalogue = useTileCatalogueQuery()
  const tiles = catalogue.data?.tiles
  return useQuery({
    queryKey: createQueryKey('tile-search', {
      q,
      domain: TILE_POSTS_DOMAIN,
      known: tiles?.length ?? -1,
    }),
    queryFn: async () => {
      const known = searchCatalogue(tiles ?? [], q)
      let more: CatalogueTile[] = []
      try {
        const posts = await fetchTilePosts(client, {q, sort: 'top', pages: 1})
        more = tilesFromPosts(
          await trustedTilePosts(queryClient, client, posts),
        )
      } catch {
        // The catalogue's own matches stand without it.
      }
      const have = new Set(known.map(tile => tile.uri))
      return [...known, ...more.filter(tile => !have.has(tile.uri))]
    },
    enabled:
      TILES_AVAILABLE &&
      !!TILE_POSTS_DOMAIN &&
      q.length >= MIN_SEARCH_LENGTH &&
      !catalogue.isLoading,
    staleTime: STALE.MINUTES.FIVE,
  })
}
