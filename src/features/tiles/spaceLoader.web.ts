import {type Tile, type TileLoadOptions} from '@dasl/tile-loader'

import {isSpaceTileUri} from './detect'
import {getTileMothership} from './mothership'
import {isTileForbidden, type TileViewer, type TileViewerSession} from './space'

/**
 * Loads tiles that are in a space (`at:space/…` addresses, see `space.ts`).
 *
 * This is `@dasl/tile-loader`'s own path, and none of mu's: its AT loader,
 * let into spaces by `spaceAuthorizer`, which gets the viewer a credential
 * for the space from their session and has the tile's record proven by its
 * author's PDS. Each request for the record and for a blob goes to that PDS
 * with the credential, and nowhere else: not through the blob CDN
 * (`TILES_BLOB_URL`), which fetches without credentials and keeps what it
 * fetched for everyone. The tile's resources are fetched whole and checked
 * against their CIDs before it runs, and kept in memory with the tile.
 *
 * `mothership.web.ts` loads public tiles, as before; that loader does not
 * take these addresses, and this one takes no others.
 */

/**
 * How everything of a tile in a space is asked for: with nothing of the
 * page's own (no cookies, no referrer), and kept by no cache. What a PDS
 * answers to a credential is one viewer's, and a browser can be another
 * account's a moment later.
 */
const privateFetch: typeof globalThis.fetch = (input, init) =>
  globalThis.fetch(input, {
    ...init,
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  })

type SpaceLoader = {
  load(
    url: string,
    mothership: ReturnType<typeof getTileMothership>,
    options?: TileLoadOptions,
  ): Promise<Tile | false | undefined>
}

/**
 * A loader for one viewer. The loader's pieces for spaces bring
 * `@atproto/lex-space` and what it needs with them, so they are loaded when
 * the first tile in a space is, and not with the app.
 */
async function makeSpaceLoader(
  session?: TileViewerSession,
): Promise<SpaceLoader> {
  const [{ATTileLoader}, {spaceAuthorizer}] = await Promise.all([
    import('@dasl/tile-loader/at'),
    import('@dasl/tile-loader/space'),
  ])
  // The loader and what lets it in are given the same way to ask.
  return new ATTileLoader({
    fetch: privateFetch,
    space: spaceAuthorizer({fetch: privateFetch, session}),
  })
}

/*
 * One loader for each session, and one for nobody: a credential is its
 * viewer's, so whoever signs in next gets a loader, and credentials, of
 * their own. Credentials are kept in memory only, for the minutes they
 * last, and go with the session they were made for.
 */
const bySession = new WeakMap<TileViewerSession, Promise<SpaceLoader>>()
let forAnyone: Promise<SpaceLoader> | undefined

function spaceLoaderFor(session?: TileViewerSession): Promise<SpaceLoader> {
  const known = session ? bySession.get(session) : forAnyone
  if (known) return known
  const loader = makeSpaceLoader(session)
  if (session) bySession.set(session, loader)
  else forAnyone = loader
  // A loader that could not be made is made again by whoever asks next.
  loader.catch(() => {
    if (session) bySession.delete(session)
    else forAnyone = undefined
  })
  return loader
}

/**
 * Loads the tile at an address in a space, for a viewer. Its record is
 * fetched and proven here; its resources when it is put in a frame, which
 * says how that went (`TileFrame`'s `onLoadError`).
 *
 * `options` say which tile is expected, by the CID of its record or of its
 * manifest, as for any tile (`TileLoadOptions`).
 *
 * Rejects with the loader's `TileLoadError`: `forbidden` when the viewer is
 * not let in (`isTileForbidden`). A viewer signed in through their account's
 * sign-in page is asked for as themselves; if that is refused (they are not
 * in the space, or their session was never granted spaces), the tile is
 * asked for once more as anyone would, so that a space anyone may read
 * opens for them as it does for someone signed out. A viewer signed in with
 * an app password, or not at all, is only ever asked for as anyone.
 */
export async function loadSpaceTile(
  uri: string,
  viewer: TileViewer,
  options: TileLoadOptions = {},
): Promise<Tile> {
  const notOne = () => new Error(`Not a tile in a space: ${uri}`)
  if (!isSpaceTileUri(uri)) throw notOne()
  const mothership = getTileMothership()
  const loadAs = async (session?: TileViewerSession) => {
    const loader = await spaceLoaderFor(session)
    const tile = await loader.load(uri, mothership, options)
    if (!tile) throw notOne()
    return tile
  }
  if (viewer.kind !== 'oauth') return loadAs()
  try {
    return await loadAs(viewer.session)
  } catch (e) {
    if (!isTileForbidden(e)) throw e
    // What the viewer is told is why they, signed in, were refused.
    return loadAs().catch(() => {
      throw e
    })
  }
}
