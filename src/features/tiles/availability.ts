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
 * Whether this build has tiles at all. Every tiles gate asks this before
 * anything else, the remote policy included: when false nothing about a tile
 * is fetched or played, posts show their tile as the plain link card it is,
 * and the Apps tab and the tile routes are not there.
 */
export const TILES_AVAILABLE: boolean = !IS_NATIVE || TILES_NATIVE_ENABLED

/** Thrown where something of a tile would be fetched in a build without tiles. */
export class TilesUnavailableError extends Error {
  constructor() {
    super('Tiles are not available in this build')
  }
}
