import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'
import {type QueryClient, useQuery, useQueryClient} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {app} from '#/lexicons'
import {TILES_AVAILABLE} from './availability'
import {TILES_BLOB_URL} from './constants'
import {
  hiddenKey,
  type TileCategory,
  tileIsListable,
  type TilesHidden,
} from './curation'
import {parseTileUri} from './detect'
import {tileRecordQueryOptions} from './installs'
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
 * Only tiles by verified authors are listed, as only those run. A search
 * finds every one of them. Trending is narrower: it leaves out the tiles the
 * curation hides, those with no icon of their own and the articles
 * (`tileIsListable` in `curation.ts`), so that it reads as a list of minis
 * worth keeping. The categories are not worked out here at all: they are
 * lists picked by hand, which this file only checks (`fetchTileCategory`).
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
  /** How it is doing right now: what Trending is ordered by (`postHeat`). */
  heat: number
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

/** How long it takes for a post to count half as much towards Trending. */
const HEAT_HALF_LIFE_DAYS = 3

/**
 * What one post adds to its tile's place in Trending: the square root of
 * its likes, reposts, quotes and replies, halved for every three days since
 * it was posted. The root is what lets a tile that several people have
 * posted to some notice pass one that a single post made popular, and the
 * halving is what lets this week's pass last week's.
 */
export function postHeat(post: PostView, now: number): number {
  const posted = Date.parse(post.indexedAt)
  const days = Number.isFinite(posted)
    ? Math.max(0, (now - posted) / (24 * 3600e3))
    : 0
  return Math.sqrt(engagement(post)) * 0.5 ** (days / HEAT_HALF_LIFE_DAYS)
}

/**
 * The tiles a set of posts carries, each once: the one whose posts have
 * fared best first, and among equals the one posted last.
 */
export function tilesFromPosts(
  posts: PostView[],
  now: number = Date.now(),
): CatalogueTile[] {
  const tiles = new Map<string, CatalogueTile & {best: number}>()
  for (const post of posts) {
    const card = getTileCard(post)
    const parsed = card ? parseTileUri(card.ref.uri) : undefined
    if (!card || !parsed) continue
    const score = engagement(post)
    const heat = postHeat(post, now)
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
        heat,
        latest: post.indexedAt,
        text: said,
        best: score,
      })
      continue
    }
    known.posts++
    known.score += score
    known.heat += heat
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
export const TRENDING_LENGTH = 12
/** How many of the best-placed tiles are looked at to find that many that may be listed. */
const TRENDING_CANDIDATES = 40

/**
 * The tiles of the last week in the order Trending shows them: by how they
 * are doing right now (`postHeat`), and among equals the one posted last.
 */
export function trendingTiles(
  posts: PostView[],
  now: number = Date.now(),
): CatalogueTile[] {
  const since = new Date(now - TRENDING_DAYS * 24 * 3600e3).toISOString()
  return tilesFromPosts(
    posts.filter(post => post.indexedAt >= since),
    now,
  ).sort((x, y) => y.heat - x.heat || y.latest.localeCompare(x.latest))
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

type TilePostsQuery = {q: string; sort: 'top' | 'latest'; pages: number}

/**
 * One way of asking the app view for tile posts. `param` names the host in
 * the search's own `domain` parameter; `operator` writes it into the words
 * searched for, as `domain:<host>`.
 */
type DomainForm = 'param' | 'operator'

/** The form that last answered with tile posts, tried first from then on. */
let knownDomainForm: DomainForm | undefined

async function searchTilePosts(
  client: Client,
  params: TilePostsQuery,
  form: DomainForm,
): Promise<PostView[]> {
  const words = params.q === '*' ? '' : params.q
  const q =
    form === 'param' ? params.q : `${words} domain:${TILE_POSTS_DOMAIN}`.trim()
  const posts: PostView[] = []
  let cursor: string | undefined
  for (let page = 0; page < params.pages; page++) {
    let data
    try {
      data = await client.call(app.bsky.feed.searchPosts, {
        q,
        ...(form === 'param' ? {domain: TILE_POSTS_DOMAIN} : {}),
        sort: params.sort,
        limit: 100,
        cursor,
      })
    } catch (e) {
      // A later page that fails costs its posts, not the ones already read.
      if (page === 0) throw e
      break
    }
    posts.push(...data.posts)
    cursor = data.cursor
    if (!cursor || data.posts.length === 0) break
  }
  return posts
}

/**
 * Tile posts, by the app view's search: those linking through the tiles
 * host.
 *
 * App views do not agree on how the host is named. Bluesky's takes the
 * `domain` parameter with any words, `*` included. Eurosky's ignores the
 * parameter when the words are `*` and answers with posts of every kind,
 * but honours `domain:<host>` among the words. So the form that worked last
 * is asked first, and when its answer has posts but not one of them carries
 * a tile, the other form is asked. Without that, moving to another app view
 * would empty Trending and the search with no error to show for it.
 */
async function fetchTilePosts(
  client: Client,
  params: TilePostsQuery,
): Promise<PostView[]> {
  const first: DomainForm = knownDomainForm ?? 'param'
  const second: DomainForm = first === 'param' ? 'operator' : 'param'
  const hasTile = (posts: PostView[]) => posts.some(post => getTileCard(post))
  const posts = await searchTilePosts(client, params, first)
  if (posts.length === 0 || hasTile(posts)) {
    if (posts.length > 0) knownDomainForm = first
    return posts
  }
  try {
    const others = await searchTilePosts(client, params, second)
    if (hasTile(others)) {
      knownDomainForm = second
      return others
    }
  } catch {
    // The first answer stands: it had no tiles in it, and nor has this.
  }
  return []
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

/** Runs a check on each of some things, a few at a time, and keeps those that pass. */
async function keep<T>(
  items: T[],
  passes: (item: T) => Promise<boolean>,
  atOnce: number = 8,
): Promise<T[]> {
  const kept: T[] = []
  for (let i = 0; i < items.length; i += atOnce) {
    const batch = items.slice(i, i + atOnce)
    const verdicts = await Promise.all(
      batch.map(item => passes(item).catch(() => false)),
    )
    batch.forEach((item, at) => {
      if (verdicts[at]) kept.push(item)
    })
  }
  return kept
}

/** Whether a tile's record can be read, and may be listed (`tileIsListable`). */
async function fetchIsListable(
  queryClient: QueryClient,
  uri: string,
  hidden: TilesHidden,
): Promise<boolean> {
  const record = await queryClient.fetchQuery(tileRecordQueryOptions(uri))
  return tileIsListable(record, hidden)
}

/**
 * The tile posts there are to go by: the best-faring and the latest, a few
 * hundred at most. Trending and search are both worked out from these.
 * Trending is the best-placed tiles that may be listed: their records are
 * read to find that out, which the cards then show from the cache.
 */
export async function fetchTileCatalogue(
  queryClient: QueryClient,
  client: Client,
  hidden: TilesHidden,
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
  const candidates = trendingTiles(posts).slice(0, TRENDING_CANDIDATES)
  const trending = await keep(candidates, tile =>
    fetchIsListable(queryClient, tile.uri, hidden),
  )
  return {
    tiles: tilesFromPosts(posts),
    trending: trending.slice(0, TRENDING_LENGTH),
  }
}

export function useTileCatalogueQuery(hidden: TilesHidden | undefined) {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-catalogue', {
      domain: TILE_POSTS_DOMAIN,
      hidden: hidden ? hiddenKey(hidden) : '',
    }),
    queryFn: () => fetchTileCatalogue(queryClient, client, hidden!),
    enabled: TILES_AVAILABLE && !!TILE_POSTS_DOMAIN && !!hidden,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * The tiles of a category that can be shown, in the order the curation has
 * them: by a verified author, as only those run, with a record that can
 * still be read, and listable. A tile that has been deleted, or whose
 * author is no longer verified, drops out here without the curation having
 * to be touched.
 */
export async function fetchTileCategory(
  queryClient: QueryClient,
  client: Client,
  tiles: string[],
  hidden: TilesHidden,
): Promise<string[]> {
  return keep(tiles, async uri => {
    const did = parseTileUri(uri)?.repo
    if (!did) return false
    if (!(await fetchIsTrustedTileAuthor(queryClient, client, did))) {
      return false
    }
    return fetchIsListable(queryClient, uri, hidden)
  })
}

export function useTileCategoryQuery(
  category: TileCategory,
  hidden: TilesHidden,
) {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-category', {
      id: category.id,
      tiles: category.tiles.join(' '),
      hidden: hiddenKey(hidden),
    }),
    queryFn: () =>
      fetchTileCategory(queryClient, client, category.tiles, hidden),
    enabled: TILES_AVAILABLE,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * Tiles matching a search. First those of the catalogue that match by name,
 * description or what was said of them; then whatever the app view's own
 * search of tile posts adds, which reaches posts the catalogue did not hold.
 */
export function useTileSearchQuery(
  query: string,
  hidden: TilesHidden | undefined,
) {
  const q = query.trim()
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  const catalogue = useTileCatalogueQuery(hidden)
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
      !!hidden &&
      !catalogue.isLoading,
    staleTime: STALE.MINUTES.FIVE,
  })
}
