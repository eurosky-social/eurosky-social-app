import {type Client} from '@atproto/lex'
import {type AtUriString} from '@atproto/syntax'
import {
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {getErrorStatus, isRecordNotFoundError} from '#/lib/xrpc-error'
import {GCTIME, STALE} from '#/state/queries'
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
import {isTilePdsDown, TileRepoGoneError} from './pds'
import {fetchIsTrustedTileAuthor, fetchTileAuthorVerdict} from './permissions'
import {getTileCard} from './record'
import {NotATileError, type TileRecord} from './resolve'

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

/**
 * A tile as Trending keeps it: what its card shows before the record has
 * been read. The list is saved on the device, so it holds no more than that.
 */
export type TrendingTile = Pick<CatalogueTile, 'uri' | 'title' | 'description'>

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
/** How many of those are shown to begin with, and so are put together first. */
export const TRENDING_FIRST = 6
/**
 * How many of the best-placed tiles are looked at, at most, to find that
 * many that may be listed. They are looked at in order and only until
 * enough have passed, so this is what a week with little to list costs.
 */
const TRENDING_CANDIDATES = 60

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
 * One way of asking the app view for tile posts. `operator` writes the host
 * into the words searched for, as `domain:<host>`; `param` names it in the
 * search's own `domain` parameter.
 */
type DomainForm = 'operator' | 'param'

/**
 * The form that last answered with tile posts, tried first from then on.
 * Kept per app view client: what one app view takes says nothing of the
 * next.
 */
const knownDomainForms = new WeakMap<Client, DomainForm>()

const hasTile = (posts: PostView[]) => posts.some(post => getTileCard(post))

/** When the oldest of some posts was indexed; undefined when none says. */
function oldestIndexedAt(posts: PostView[]): string | undefined {
  let oldest: string | undefined
  for (const post of posts) {
    if (!Number.isFinite(Date.parse(post.indexedAt))) continue
    if (!oldest || post.indexedAt < oldest) oldest = post.indexedAt
  }
  return oldest
}

async function searchTilePosts(
  client: Client,
  params: TilePostsQuery,
  form: DomainForm,
): Promise<PostView[]> {
  const words = params.q === '*' ? '' : params.q
  const q =
    form === 'param' ? params.q : `${words} domain:${TILE_POSTS_DOMAIN}`.trim()
  const ask = (more: {cursor?: string; until?: string}) =>
    client.call(app.bsky.feed.searchPosts, {
      q: more.until ? `${q} until:${more.until}` : q,
      ...(form === 'param' ? {domain: TILE_POSTS_DOMAIN} : {}),
      sort: params.sort,
      limit: 100,
      cursor: more.cursor,
    })
  const posts: PostView[] = []
  const seen = new Set<string>()
  let cursor: string | undefined
  /*
   * Set once a cursor has been refused: the pages after that are asked for
   * by date, each one for what is older than everything read so far.
   */
  let byDate = false
  for (let page = 0; page < params.pages; page++) {
    let data
    try {
      if (byDate) {
        const until = oldestIndexedAt(posts)
        if (!until) break
        data = await ask({until})
      } else {
        try {
          data = await ask({cursor})
        } catch (e) {
          // A later page that fails costs its posts, not the ones already read.
          if (page === 0) throw e
          /*
           * Eurosky's app view hands out a cursor and then refuses it. Its
           * answers come latest first whatever order is asked for, so the
           * next page is what is older than the oldest post read, which
           * `until:` among the words asks for.
           */
          const until = form === 'operator' ? oldestIndexedAt(posts) : undefined
          if (!until) break
          byDate = true
          data = await ask({until})
        }
      }
    } catch (e) {
      if (page === 0) throw e
      break
    }
    const fresh = data.posts.filter(post => !seen.has(post.uri))
    for (const post of fresh) seen.add(post.uri)
    posts.push(...fresh)
    cursor = data.cursor
    if (fresh.length === 0 || (!cursor && !byDate)) break
    /*
     * A first page with no tile in it is an answer to another question (the
     * host was not understood): there is nothing to read a second one for.
     */
    if (page === 0 && !hasTile(data.posts)) break
  }
  return posts
}

/**
 * Tile posts, by the app view's search: those linking through the tiles
 * host.
 *
 * App views do not agree on how the host is named. Bluesky's and Eurosky's
 * both take `domain:<host>` among the words, and that is asked first.
 * Bluesky's also takes the search's `domain` parameter, with any words, `*`
 * included; Eurosky's ignores the parameter and answers with posts of every
 * kind, which for `*` takes it five seconds. So the parameter is only the
 * second way, for an app view that does not read the words that way: it is
 * asked when the first answer could not be had, has posts but not one of
 * them carries a tile, or has no posts at all where that says little (when
 * every tile post was asked for, or while it is not known which form this
 * app view takes). The form that worked is asked first from then on. Without
 * the second way, moving to another app view could empty Trending and the
 * search with no error to show for it.
 */
async function fetchTilePosts(
  client: Client,
  params: TilePostsQuery,
): Promise<PostView[]> {
  const known = knownDomainForms.get(client)
  const first: DomainForm = known ?? 'operator'
  const second: DomainForm = first === 'operator' ? 'param' : 'operator'
  let posts: PostView[] | undefined
  let failure: unknown
  try {
    posts = await searchTilePosts(client, params, first)
  } catch (e) {
    failure = e
  }
  if (posts && hasTile(posts)) {
    knownDomainForms.set(client, first)
    return posts
  }
  // A search for words that finds nothing, asked the way that is known to work.
  if (posts?.length === 0 && known && params.q !== '*') return posts
  let others: PostView[]
  try {
    others = await searchTilePosts(client, params, second)
  } catch (e) {
    // Neither way could be asked: the first failure is the one to report.
    if (!posts) throw failure
    /*
     * An empty first answer stands. One with posts of other kinds was not
     * an answer about tiles, and now there is none: that is a failure, not
     * "no tiles", and must not be remembered as an empty list.
     */
    if (posts.length === 0) return posts
    throw e
  }
  if (hasTile(others)) {
    knownDomainForms.set(client, second)
    return others
  }
  /*
   * The second way found no tiles either. If the first could not be asked
   * at all, that is still a failure and not an empty list.
   */
  if (!posts) throw failure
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

/**
 * How long a check may hold up a list, in milliseconds. A tile's record is
 * read from its author's own PDS, and one that does not answer takes ten
 * seconds or more to fail.
 */
export const CHECK_PATIENCE = 2.5e3
/** The same for the first trending tiles, which somebody is waiting to see. */
export const FIRST_CHECK_PATIENCE = 1.2e3

/**
 * Runs a check on each of some things, in order and a few at a time, and
 * keeps those that pass. With `enough`, no more checks are started than
 * could still be needed to have that many, or `spare` more than that, and it
 * is done as soon as that many at the head of the list have passed. As one
 * check ends the next begins.
 *
 * A check that takes longer than `patience` gives up its place to the
 * next one. It still counts if it passes before the rest are done, and is
 * left out otherwise. Only when nothing else is kept are the late ones
 * waited for, so that a slow connection gives a slow list and not an error
 * (unless `waitForLate` is off, for a list that has something already).
 *
 * A check that throws could not tell (nobody could be asked): its thing is
 * left out, and when nothing at all is kept the failure is thrown on. A list
 * that could not be checked is then an error to try again, and not an empty
 * list remembered for minutes.
 */
function keep<T>(
  items: T[],
  passes: (item: T) => Promise<boolean>,
  {
    atOnce = 8,
    enough = Infinity,
    spare = 0,
    patience = CHECK_PATIENCE,
    waitForLate = true,
  }: {
    atOnce?: number
    enough?: number
    spare?: number
    patience?: number
    waitForLate?: boolean
  } = {},
): Promise<T[]> {
  const verdicts: (boolean | undefined)[] = []
  const failures: Error[] = []
  let next = 0
  let running = 0
  let late = 0
  let passed = 0
  let done = false
  // Whether the first `enough` to pass are known, whatever comes after them.
  const isHeadSettled = () => {
    let kept = 0
    for (let at = 0; at < next && kept < enough; at++) {
      if (verdicts[at] === undefined) return false
      if (verdicts[at]) kept++
    }
    return kept >= enough
  }
  return new Promise((resolve, reject) => {
    const check = async (at: number) => {
      let isLate = false
      const timer = setTimeout(() => {
        isLate = true
        running--
        late++
        pump()
      }, patience)
      try {
        verdicts[at] = await passes(items[at])
      } catch (e) {
        verdicts[at] = false
        failures.push(e instanceof Error ? e : new Error(String(e)))
      }
      clearTimeout(timer)
      if (verdicts[at]) passed++
      if (isLate) late--
      else running--
      pump()
    }
    const pump = () => {
      if (done) return
      while (
        running < atOnce &&
        next < items.length &&
        passed + running < enough + spare
      ) {
        running++
        void check(next++)
      }
      const waiting = running > 0 || (waitForLate && passed === 0 && late > 0)
      if (waiting && !isHeadSettled()) return
      done = true
      // Filtered from the list itself, so the order is the list's.
      const kept = items.filter((_, at) => verdicts[at])
      if (kept.length === 0 && failures.length > 0) reject(failures[0])
      else resolve(kept)
    }
    pump()
  })
}

/**
 * Whether a failed read of a tile's record says that the tile is not there
 * (deleted, not a tile, its account gone from its PDS or from the
 * directory), rather than that nobody could be asked (offline, a timeout, a
 * rate limit, a server error).
 */
function isTileGone(e: unknown): boolean {
  if (
    e instanceof NotATileError ||
    e instanceof TileRepoGoneError ||
    isRecordNotFoundError(e)
  ) {
    return true
  }
  const status = getErrorStatus(e)
  return (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  )
}

/**
 * Whether a tile may sit in a list: it is by a verified author, as only
 * those run, its record can be read, and it is listable (`tileIsListable`).
 * Throws when either could not be found out, and does so at once when the
 * author's PDS is known not to be answering and the record is not at hand.
 */
async function fetchIsListable(
  queryClient: QueryClient,
  client: Client,
  uri: string,
  hidden: TilesHidden,
): Promise<boolean> {
  const did = parseTileUri(uri)?.repo
  if (!did) return false
  if (!(await fetchTileAuthorVerdict(queryClient, client, did))) return false
  const options = tileRecordQueryOptions(uri)
  let record
  try {
    if (await isTilePdsDown(did)) {
      record = queryClient.getQueryData<TileRecord>(options.queryKey)
      if (!record) throw new Error(`The PDS of ${did} is not answering`)
    } else {
      record = await queryClient.fetchQuery(options)
    }
  } catch (e) {
    if (isTileGone(e)) return false
    throw e
  }
  return tileIsListable(record, hidden)
}

/**
 * The tile posts there are to go by: the best-faring and the latest, a few
 * hundred at most. Trending and the search are both worked out from these.
 * Whoever posted them: which tiles are by verified authors is found out by
 * what uses them, for the tiles it needs.
 */
export async function fetchCataloguePosts(client: Client): Promise<PostView[]> {
  const [top, latest] = await Promise.all([
    fetchTilePosts(client, {q: '*', sort: 'top', pages: 2}),
    fetchTilePosts(client, {q: '*', sort: 'latest', pages: 1}),
  ])
  return uniquePosts([...top, ...latest])
}

function cataloguePostsQueryOptions(client: Client) {
  return queryOptions({
    queryKey: createQueryKey('tile-posts', {domain: TILE_POSTS_DOMAIN}),
    queryFn: () => fetchCataloguePosts(client),
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * Asks for the tile posts ahead of what needs them. The Minis tab does, as
 * it opens: Trending cannot start before the curation is read, and the
 * posts, which take longest, need not wait for that.
 */
export function useCataloguePostsQuery() {
  const client = useAppviewClient()
  return useQuery({
    ...cataloguePostsQueryOptions(client),
    enabled: TILES_AVAILABLE && !!TILE_POSTS_DOMAIN,
  })
}

/**
 * The trending tiles: the best-placed of the week (`trendingTiles`) that may
 * be listed. They are checked in that order, a few at a time, and only
 * until there are enough: each check reads the tile's record, which its
 * card then shows from the cache.
 *
 * The first few, which are all that is shown to begin with, are checked by
 * themselves and handed to `onFirst` as soon as they are known. They then
 * keep their places: a tile that was late for them is put after them, so
 * that nothing moves under the thumb of whoever is already reading.
 */
export async function fetchTrendingTiles(
  queryClient: QueryClient,
  client: Client,
  hidden: TilesHidden,
  onFirst?: (tiles: TrendingTile[]) => void,
): Promise<TrendingTile[]> {
  const posts = await queryClient.fetchQuery(cataloguePostsQueryOptions(client))
  const candidates = trendingTiles(posts)
    .slice(0, TRENDING_CANDIDATES)
    .map(({uri, title, description}) => ({uri, title, description}))
  // Each tile is checked once: what the first few took to find is kept.
  const checks = new Map<string, Promise<boolean>>()
  const passes = (tile: TrendingTile) => {
    let check = checks.get(tile.uri)
    if (!check) {
      check = fetchIsListable(queryClient, client, tile.uri, hidden)
      checks.set(tile.uri, check)
    }
    return check
  }
  const first = (
    await keep(candidates, passes, {
      enough: TRENDING_FIRST,
      spare: 2,
      patience: FIRST_CHECK_PATIENCE,
    })
  ).slice(0, TRENDING_FIRST)
  if (first.length > 0) onFirst?.(first)
  const shown = new Set(first.map(tile => tile.uri))
  let rest: TrendingTile[] = []
  try {
    rest = await keep(
      candidates.filter(tile => !shown.has(tile.uri)),
      passes,
      {
        enough: TRENDING_LENGTH - first.length,
        waitForLate: first.length === 0,
      },
    )
  } catch (e) {
    // The first ones stand without the rest.
    if (first.length === 0) throw e
  }
  return [...first, ...rest].slice(0, TRENDING_LENGTH)
}

/** How old a saved list may be and still be shown while a new one is made. */
const SAVED_TRENDING_MS = 24 * 3600e3

function isTooOldToShow(updatedAt: number): boolean {
  return Date.now() - updatedAt > SAVED_TRENDING_MS
}

/**
 * The trending tiles, saved on the device: the list of the last visit is
 * there at once, and is replaced when the new one is complete. With none
 * saved, or only one from days ago, the first few are shown as soon as they
 * are known and the rest follow.
 *
 * `isWaiting` is whether there is nothing to show yet.
 */
export function useTrendingTilesQuery(hidden: TilesHidden) {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  const queryKey = createQueryKey(
    'tile-trending',
    {domain: TILE_POSTS_DOMAIN, hidden: hiddenKey(hidden)},
    {persistedVersion: 1},
  )
  const query = useQuery({
    queryKey,
    queryFn: () => {
      const saved = queryClient.getQueryState(queryKey)
      const hasSaved = !!saved?.data && !isTooOldToShow(saved.dataUpdatedAt)
      return fetchTrendingTiles(
        queryClient,
        client,
        hidden,
        hasSaved
          ? undefined
          : first => queryClient.setQueryData<TrendingTile[]>(queryKey, first),
      )
    },
    enabled: TILES_AVAILABLE && !!TILE_POSTS_DOMAIN,
    staleTime: STALE.MINUTES.FIVE,
    gcTime: GCTIME.INFINITY,
  })
  return {...shownTrending(query), refetch: query.refetch}
}

/**
 * What Trending shows of its query. A saved list too old to show is never
 * shown: not while a new one is made, and not after making one failed,
 * which is then an error to try again from rather than an old list.
 */
export function shownTrending(query: {
  data: TrendingTile[] | undefined
  dataUpdatedAt: number
  isPending: boolean
  isFetching: boolean
}): {data: TrendingTile[] | undefined; isWaiting: boolean} {
  const data =
    query.data && !isTooOldToShow(query.dataUpdatedAt) ? query.data : undefined
  return {data, isWaiting: query.isPending || (query.isFetching && !data)}
}

/**
 * Every tile by a verified author among the tile posts: what a search is
 * matched against. Nothing is left out for being unlisted, and no record is
 * read.
 */
export async function fetchTileCatalogue(
  queryClient: QueryClient,
  client: Client,
): Promise<CatalogueTile[]> {
  const posts = await queryClient.fetchQuery(cataloguePostsQueryOptions(client))
  return tilesFromPosts(await trustedTilePosts(queryClient, client, posts))
}

function useTileCatalogueQuery({enabled}: {enabled: boolean}) {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-catalogue', {domain: TILE_POSTS_DOMAIN}),
    queryFn: () => fetchTileCatalogue(queryClient, client),
    enabled: TILES_AVAILABLE && !!TILE_POSTS_DOMAIN && enabled,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * The tiles of a category that can be shown, in the order the curation has
 * them: by a verified author, as only those run, with a record that can
 * still be read, and listable. A tile that has been deleted, or whose
 * author is no longer verified, drops out here without the curation having
 * to be touched.
 *
 * With `first`, the tiles are checked in order only until there is one more
 * than that: what the first rows show, and whether there is more to ask
 * for. The whole category is checked when it is opened.
 */
export async function fetchTileCategory(
  queryClient: QueryClient,
  client: Client,
  tiles: string[],
  hidden: TilesHidden,
  first?: number,
): Promise<string[]> {
  const enough = first === undefined ? Infinity : first + 1
  const kept = await keep(
    tiles,
    uri => fetchIsListable(queryClient, client, uri, hidden),
    {enough},
  )
  return kept.slice(0, enough)
}

export function useTileCategoryQuery(
  category: TileCategory,
  hidden: TilesHidden,
  first?: number,
) {
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('tile-category', {
      id: category.id,
      tiles: category.tiles.join(' '),
      hidden: hiddenKey(hidden),
      first: first ?? 0,
    }),
    queryFn: () =>
      fetchTileCategory(queryClient, client, category.tiles, hidden, first),
    enabled: TILES_AVAILABLE,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * Tiles matching a search. First those of the catalogue that match by name,
 * description or what was said of them; then whatever the app view's own
 * search of tile posts adds, which reaches posts the catalogue did not hold.
 *
 * The two are asked for side by side and neither waits for the other, nor
 * for Trending or the curation: a search needs neither. What one has found
 * is shown while the other is still out, and stands if the other fails.
 */
export function useTileSearchQuery(query: string): {
  data: CatalogueTile[] | undefined
  isLoading: boolean
  isError: boolean
} {
  const q = query.trim()
  const queryClient = useQueryClient()
  const client = useAppviewClient()
  const enabled =
    TILES_AVAILABLE && !!TILE_POSTS_DOMAIN && q.length >= MIN_SEARCH_LENGTH
  const catalogue = useTileCatalogueQuery({enabled})
  const more = useQuery({
    queryKey: createQueryKey('tile-search', {q, domain: TILE_POSTS_DOMAIN}),
    queryFn: async () => {
      const posts = await fetchTilePosts(client, {q, sort: 'top', pages: 1})
      return tilesFromPosts(await trustedTilePosts(queryClient, client, posts))
    },
    enabled,
    staleTime: STALE.MINUTES.FIVE,
  })
  if (!enabled) return {data: undefined, isLoading: false, isError: false}
  const known = catalogue.data ? searchCatalogue(catalogue.data, q) : []
  const have = new Set(known.map(tile => tile.uri))
  const found = [
    ...known,
    ...(more.data ?? []).filter(tile => !have.has(tile.uri)),
  ]
  // Both have answered, or failed: what there is, is all there will be.
  const settled =
    (!!catalogue.data || catalogue.isError) && (!!more.data || more.isError)
  const isError = catalogue.isError && more.isError
  return {
    data: !isError && (settled || found.length > 0) ? found : undefined,
    isLoading: !settled && found.length === 0,
    isError,
  }
}
