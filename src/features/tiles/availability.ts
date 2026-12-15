import {IS_NATIVE} from '#/env'

/**
 * Build-time switch for tiles in the native apps, off unless the build sets
 * `EXPO_PUBLIC_ENABLE_TILES_NATIVE=true`. The native path has open problems
 * (see README, "Native"), so iOS and Android builds keep tiles out whatever
 * the remote policy record says. The web ignores it: there the record decides.
 */
export const TILES_NATIVE_ENABLED: boolean =
  process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE === 'true'

/**
 * Build-time switch for tiles in any build, on unless the build sets
 * `EXPO_PUBLIC_ENABLE_TILES=false`. It is how a web build leaves tiles out
 * (the policy record only pauses them, and is shared by every build of the
 * brand); a native build also needs {@link TILES_NATIVE_ENABLED}.
 */
export const TILES_ENABLED: boolean =
  process.env.EXPO_PUBLIC_ENABLE_TILES !== 'false'

/**
 * Whether this build has tiles at all. Every tiles gate asks this before
 * anything else, the remote policy included: when false nothing about a tile
 * is fetched or played, posts show their tile as the plain link card it is,
 * and the Apps tab and the tile routes are not there.
 */
export const TILES_AVAILABLE: boolean =
  TILES_ENABLED && (!IS_NATIVE || TILES_NATIVE_ENABLED)

/** Thrown where something of a tile would be fetched in a build without tiles. */
export class TilesUnavailableError extends Error {
  constructor() {
    super('Tiles are not available in this build')
  }
}
