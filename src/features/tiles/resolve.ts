import {type AtIdentifierString} from '@atproto/syntax'

import {createServiceClient} from '#/lib/lexClient'
import {type ComposerImage} from '#/state/gallery'
import {com} from '#/lexicons'
import {TILES_AVAILABLE, TilesUnavailableError} from './availability'
import {TILE_COLLECTION} from './constants'
import {canonicalTileUri, parseTileUri} from './detect'
import {type TileManifest, tileScreenshotUrl} from './manifest'
import {readFromPds, resolveTileRepo} from './pds'
import {type TileRef} from './record'
import {makeTileThumb} from './thumb'

export type TileRecord = {
  /** Canonical pointer: the repo as a DID, plus the record CID. */
  ref: TileRef
  did: string
  pds: string
  manifest: TileManifest
}

export class NotATileError extends Error {
  constructor(uri: string) {
    super(`Not a tile: ${uri}`)
  }
}

/**
 * Reads a tile record from its author's PDS. The repo in the URI may be a
 * handle (one typed into the composer, or in the address of a tile's page);
 * a PDS only serves `getRecord` for repos it hosts, so the author's DID and
 * PDS are resolved first (`pds.ts`, which remembers a DID's PDS for a while)
 * and the read goes to an unauthenticated client pointed there.
 *
 * The pointer handed back names the repo by the DID that was resolved, the
 * one resolution there is: everything after this (the check on the author,
 * the loading of the tile) goes by that DID. It is put together here rather
 * than taken from the PDS's answer, which is the author's to write.
 */
export async function fetchTileRecord(uri: string): Promise<TileRecord> {
  if (!TILES_AVAILABLE) throw new TilesUnavailableError()
  const parsed = parseTileUri(uri)
  if (!parsed) throw new NotATileError(uri)
  const {did, pds} = await resolveTileRepo(parsed.repo)
  const client = createServiceClient(pds)
  const record = await readFromPds(pds, () =>
    client.call(com.atproto.repo.getRecord, {
      repo: did as AtIdentifierString,
      collection: TILE_COLLECTION,
      rkey: parsed.rkey,
    }),
  )
  const manifest = (record.value as {tile?: TileManifest} | undefined)?.tile
  if (!manifest || typeof manifest !== 'object' || !manifest.resources) {
    throw new NotATileError(uri)
  }
  return {
    ref: {uri: canonicalTileUri(did, parsed.rkey), cid: record.cid},
    did,
    pds,
    manifest,
  }
}

export type ResolvedTile = TileRecord & {
  title: string
  description: string
  thumb: ComposerImage | undefined
}

/** A tile with the material for its card: name, description, screenshot. */
export async function resolveTile(uri: string): Promise<ResolvedTile> {
  const tile = await fetchTileRecord(uri)
  const screenshotUrl = tileScreenshotUrl(tile.manifest, tile.pds, tile.did)
  return {
    ...tile,
    title: tile.manifest.name ?? '',
    description: tile.manifest.description ?? '',
    thumb: screenshotUrl ? await makeTileThumb(screenshotUrl) : undefined,
  }
}
