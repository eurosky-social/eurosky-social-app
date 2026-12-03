import {type AtUriString} from '@atproto/syntax'

import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {TILES_AVAILABLE} from './availability'
import {tileUriDid} from './detect'

/**
 * A pointer from a link card to the tile it stands for: the at-URI of the
 * `ing.dasl.masl` record, its repo a DID, and, when known, the CID of that
 * record at posting time (a strongRef, so a renderer can tell when the tile
 * has since been republished).
 */
export type TileRef = {
  uri: AtUriString
  cid?: string
}

/**
 * An `app.bsky.embed.external#external` extended with the tile pointer. The
 * card is an ordinary link card to the post itself on mu, so every client
 * shows something sensible; mu reads `tile` and activates the tile in place.
 *
 * Lexicon objects admit unknown fields, so the PDS stores this as is, but the
 * appview's `#viewExternal` only carries the fields it knows: renderers read
 * the pointer from the post record (`PostView.record`), never from the view.
 */
export type TileExternal = app.bsky.embed.external.External & {
  tile?: TileRef
}

/**
 * The pointer a card carries, if it is one mu acts on: a tile URI that names
 * the repo by DID, which is how mu writes it. One that names it by handle is
 * no pointer at all, and its card stays an ordinary link card: the handle
 * would have to be resolved to learn whose tile it is, once to check the
 * author and again to load the tile, and the owner of the name decides what
 * each of those lookups is told (`tileUriDid`).
 */
function asTileRef(value: unknown): TileRef | undefined {
  if (!value || typeof value !== 'object') return undefined
  const {uri, cid} = value as {uri?: unknown; cid?: unknown}
  if (typeof uri !== 'string' || !tileUriDid(uri)) return undefined
  return {
    uri: uri as AtUriString,
    cid: typeof cid === 'string' ? cid : undefined,
  }
}

/** The tile pointer in a post record's embed, if it carries one. */
export function getTileRefFromRecordEmbed(embed: unknown): TileRef | undefined {
  let external: unknown
  if (bsky.isType(app.bsky.embed.external, embed)) {
    external = embed.external
  } else if (
    bsky.isType(app.bsky.embed.recordWithMedia, embed) &&
    bsky.isType(app.bsky.embed.external, embed.media)
  ) {
    external = embed.media.external
  }
  if (!external || typeof external !== 'object') return undefined
  return asTileRef((external as TileExternal).tile)
}

/**
 * The tile pointer of a post, read from its record. Never one in a build
 * without tiles (`availability.ts`), so the post is the link card it is.
 */
export function getTileRef(
  post: app.bsky.feed.defs.PostView | undefined,
): TileRef | undefined {
  if (!TILES_AVAILABLE) return undefined
  if (!post || !bsky.isType(app.bsky.feed.post, post.record)) return undefined
  return getTileRefFromRecordEmbed(post.record.embed)
}

/**
 * What a tile post says of its tile: the pointer, the name and description
 * on its card (the tile's own, at the time it was posted), and the post's
 * text. Undefined for a post that carries no tile.
 */
export function getTileCard(
  post: app.bsky.feed.defs.PostView | undefined,
):
  {ref: TileRef; title: string; description: string; text: string} | undefined {
  if (!post || !bsky.isType(app.bsky.feed.post, post.record)) return undefined
  const ref = getTileRefFromRecordEmbed(post.record.embed)
  if (!ref) return undefined
  const embed: unknown = post.record.embed
  let external: {title?: unknown; description?: unknown} | undefined
  if (bsky.isType(app.bsky.embed.external, embed)) {
    external = embed.external
  } else if (
    bsky.isType(app.bsky.embed.recordWithMedia, embed) &&
    bsky.isType(app.bsky.embed.external, embed.media)
  ) {
    external = embed.media.external
  }
  const text = (value: unknown, max: number) =>
    typeof value === 'string' ? value.trim().slice(0, max) : ''
  return {
    ref,
    title: text(external?.title, 120),
    description: text(external?.description, 400),
    text: text(post.record.text, 600),
  }
}
