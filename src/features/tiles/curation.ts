import {type AtIdentifierString, type AtUriString} from '@atproto/syntax'
import {queryOptions, useQuery} from '@tanstack/react-query'
import {countGraphemes} from 'unicode-segmenter/grapheme'

import {createServiceClient} from '#/lib/lexClient'
import {isRecordNotFoundError} from '#/lib/xrpc-error'
import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {com} from '#/lexicons'
import {TILES_AVAILABLE} from './availability'
import DEFAULT_TILES_CURATION from './curation.default.json'
import {canonicalTileUri, parseTileUri} from './detect'
import {tileIcon} from './manifest'
import {resolveTileRepo} from './pds'
import {TILES_POLICY_REPO} from './policy'
import {type TileRecord} from './resolve'

/**
 * What the Minis tab shows beyond a search: the categories, each a list of
 * tiles picked by hand, and what is kept out of the lists that fill
 * themselves (the trending ones).
 *
 * Any tile by a verified author can be searched for and played. The lists
 * are narrower on purpose: a category holds what someone chose to put in it,
 * and Trending leaves out what `hidden` names, tiles with no icon of their
 * own, and articles, so that a first experiment or a one-off does not sit
 * beside the minis worth keeping.
 *
 * The curation is a `social.mu.tiles.curation` record
 * (lexicons/social/mu/tiles/curation.json) in the brand's admin repo, the
 * one that holds the tiles policy, so it changes without a release
 * (services/tiles/curation.mjs writes it). With no record there, or none
 * that can be read, the tab goes by the curation the build carries
 * (`curation.default.json`, which is also what that script starts a record
 * from).
 */
export const TILES_CURATION_COLLECTION = 'social.mu.tiles.curation'

export type TileCategory = {
  /** A short word that names the category for good, such as `games`. */
  id: string
  /** Its name in English, shown when the app has no translation for the id. */
  name: string
  /** The tiles in it, in the order they are shown; each repo a DID. */
  tiles: AtUriString[]
}

export type TilesHidden = {
  /** Tiles never listed, by at-URI. */
  tiles: string[]
  /** Tiles whose name or description has one of these in it are not listed. */
  text: string[]
  /** Tiles whose manifest names one of these categories are not listed. */
  categories: string[]
}

export type TilesCuration = {
  categories: TileCategory[]
  hidden: TilesHidden
}

/*
 * The limits of the lexicon. The record is written with no PDS checking it
 * against its schema, so they are applied here, to whatever is read.
 */
const MAX_CATEGORIES = 12
const MAX_TILES_PER_CATEGORY = 100
const MAX_HIDDEN = 500
const MAX_HIDDEN_WORDS = 50
const MAX_NAME_GRAPHEMES = 40
const MAX_NAME_BYTES = 400
const MAX_HIDDEN_TEXT_BYTES = 200
const MAX_HIDDEN_CATEGORY_BYTES = 64

/** A string's length in UTF-8, which is what a lexicon's `maxLength` counts. */
function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length
}

/** The strings of a list, trimmed; one that is empty or too long is dropped. */
function strings(value: unknown, max: number, maxBytes: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim())
    .filter(item => item && utf8Length(item) <= maxBytes)
    .slice(0, max)
}

/** A category's name as its record gives it; undefined for none, or one too long. */
function categoryName(value: unknown): string | undefined {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || utf8Length(name) > MAX_NAME_BYTES) return undefined
  return countGraphemes(name) <= MAX_NAME_GRAPHEMES ? name : undefined
}

/**
 * The tiles a list names, each once and by DID; anything else is dropped.
 * An entry is the tile's at-URI, alone or as the `uri` of an object, whose
 * `note` (the tile's name, say) is for whoever keeps the list.
 */
function tileUris(value: unknown, max: number): AtUriString[] {
  const seen = new Set<string>()
  const uris: AtUriString[] = []
  const entries: unknown[] = Array.isArray(value)
    ? value.slice(0, MAX_HIDDEN)
    : []
  for (const entry of entries) {
    const item: unknown =
      entry && typeof entry === 'object' && 'uri' in entry ? entry.uri : entry
    if (typeof item !== 'string') continue
    const parsed = parseTileUri(item.trim())
    if (!parsed || !parsed.repo.startsWith('did:')) continue
    const uri = canonicalTileUri(parsed.repo, parsed.rkey)
    if (seen.has(uri)) continue
    seen.add(uri)
    uris.push(uri)
    if (uris.length >= max) break
  }
  return uris
}

/**
 * The curation a record holds. Undefined for a value that is not one, or
 * that has not one usable category in it (a record gone wrong, which must
 * not empty the tab), which leaves the build's own in place. A category
 * with nothing usable in it is left out rather than shown empty, and one
 * whose name is missing or too long goes by its id.
 */
export function parseTilesCuration(value: unknown): TilesCuration | undefined {
  if (!value || typeof value !== 'object') return undefined
  const {categories, hidden} = value as {
    categories?: unknown
    hidden?: unknown
  }
  if (!Array.isArray(categories)) return undefined
  const seen = new Set<string>()
  const parsed: TileCategory[] = []
  for (const category of categories) {
    if (!category || typeof category !== 'object') continue
    const {id, name, tiles} = category as {
      id?: unknown
      name?: unknown
      tiles?: unknown
    }
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,31}$/.test(id)) {
      continue
    }
    if (seen.has(id)) continue
    const uris = tileUris(tiles, MAX_TILES_PER_CATEGORY)
    if (uris.length === 0) continue
    seen.add(id)
    parsed.push({
      id,
      name: categoryName(name) ?? id,
      tiles: uris,
    })
    if (parsed.length >= MAX_CATEGORIES) break
  }
  if (parsed.length === 0) return undefined
  const h = (hidden && typeof hidden === 'object' ? hidden : {}) as {
    tiles?: unknown
    text?: unknown
    categories?: unknown
  }
  return {
    categories: parsed,
    hidden: {
      tiles: tileUris(h.tiles, MAX_HIDDEN),
      text: strings(h.text, MAX_HIDDEN_WORDS, MAX_HIDDEN_TEXT_BYTES).map(text =>
        text.toLowerCase(),
      ),
      categories: strings(
        h.categories,
        MAX_HIDDEN_WORDS,
        MAX_HIDDEN_CATEGORY_BYTES,
      ).map(c => c.toLowerCase()),
    },
  }
}

/** The curation the build carries, read the way a record's would be. */
export const BUILT_IN_TILES_CURATION: TilesCuration = parseTilesCuration(
  DEFAULT_TILES_CURATION,
)!

/**
 * Whether a tile may sit in a list that is put together for the user: a
 * category, or Trending. It needs an icon of its own, and must not be among
 * what the curation hides. A search finds it all the same.
 */
export function tileIsListable(
  record: TileRecord,
  hidden: TilesHidden,
): boolean {
  const {manifest} = record
  if (!tileIcon(manifest, record.pds, record.did)) return false
  if (hidden.tiles.includes(record.ref.uri)) return false
  const categories = Array.isArray(manifest.categories)
    ? manifest.categories
    : []
  if (
    categories.some(
      category =>
        typeof category === 'string' &&
        hidden.categories.includes(category.trim().toLowerCase()),
    )
  ) {
    return false
  }
  const said = `${typeof manifest.name === 'string' ? manifest.name : ''} ${
    typeof manifest.description === 'string' ? manifest.description : ''
  }`.toLowerCase()
  return !hidden.text.some(text => said.includes(text))
}

/** The curation in the admin repo; the build's own when there is none. */
async function readTilesCuration(): Promise<TilesCuration> {
  if (!TILES_POLICY_REPO) return BUILT_IN_TILES_CURATION
  const {did, pds} = await resolveTileRepo(TILES_POLICY_REPO)
  const client = createServiceClient(pds)
  try {
    const record = await client.call(com.atproto.repo.getRecord, {
      repo: did as AtIdentifierString,
      collection: TILES_CURATION_COLLECTION,
      rkey: 'self',
    })
    return parseTilesCuration(record.value) ?? BUILT_IN_TILES_CURATION
  } catch (e) {
    if (isRecordNotFoundError(e)) return BUILT_IN_TILES_CURATION
    throw e
  }
}

export function tilesCurationQueryOptions() {
  return queryOptions<TilesCuration>({
    queryKey: createQueryKey('tiles-curation', {
      repo: TILES_POLICY_REPO ?? '',
    }),
    queryFn: readTilesCuration,
    staleTime: STALE.MINUTES.FIVE,
    enabled: TILES_AVAILABLE,
  })
}

/**
 * The curation to show by. Undefined while the record is being asked for,
 * so that the build's lists do not flash before the record's; the build's
 * own once the record turns out to be out of reach.
 */
export function useTilesCuration(): TilesCuration | undefined {
  const {data, isError} = useQuery(tilesCurationQueryOptions())
  if (data) return data
  return isError ? BUILT_IN_TILES_CURATION : undefined
}

/** A stable word for what is hidden, for the keys of the queries that go by it. */
export function hiddenKey(hidden: TilesHidden): string {
  return JSON.stringify([hidden.tiles, hidden.text, hidden.categories])
}
