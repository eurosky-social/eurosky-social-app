import {type AtUriString} from '@atproto/syntax'
import {parseSpaceTileAddress} from '@dasl/tile-lexicon'

import {TILE_COLLECTION} from './constants'

const COLLECTION = TILE_COLLECTION.replace(/\./g, '\\.')

/*
 * The repo is a DID or a handle (anything without a slash or whitespace), the
 * record key any AT record key. Anchored: this one is for a whole string.
 */
const TILE_URI_RE = new RegExp(
  `^at://([^/\\s]+)/${COLLECTION}/([A-Za-z0-9._:~-]+)$`,
)

/* Unanchored, for scanning free text. Trailing punctuation is trimmed below. */
const TILE_URI_IN_TEXT_RE = new RegExp(
  `at://[^/\\s]+/${COLLECTION}/[A-Za-z0-9._:~-]+`,
  'g',
)

export type ParsedTileUri = {
  /** The at-URI, trimmed. */
  uri: string
  /** The repo part: a DID or a handle. */
  repo: string
  rkey: string
}

/** Parses `at://<repo>/ing.dasl.masl/<rkey>`; undefined for anything else. */
export function parseTileUri(input: string): ParsedTileUri | undefined {
  const match = TILE_URI_RE.exec(input.trim())
  if (!match) return undefined
  return {uri: match[0], repo: match[1], rkey: match[2]}
}

export function isTileUri(input: string): boolean {
  return parseTileUri(input) !== undefined
}

export type ParsedSpaceTileUri = {
  /** The tile's whole address, trimmed. */
  uri: string
  /** The address of the space it is in: `at:space/<authority>/<type>/<key>`. */
  space: string
  /** The tile's author, whose repo in the space holds it: always a DID. */
  repo: string
  rkey: string
}

/**
 * Parses the address of a tile in a space, where only those the space lets
 * in can read it:
 * `at:space/<authority>/<type>/<key>/<author>/ing.dasl.masl/<rkey>`, with
 * DIDs and never handles. Undefined for anything else, a public tile's
 * at-URI included.
 *
 * It is kept apart from `parseTileUri` on purpose. What takes a public
 * tile's parts puts them back together as `at://<repo>/…/<rkey>`, and a
 * tile in a space read that way would be another tile, or none: each caller
 * that should know a tile in a space asks for one by name.
 */
export function parseSpaceTileUri(
  input: string,
): ParsedSpaceTileUri | undefined {
  const parsed = parseSpaceTileAddress(input.trim())
  if (!parsed) return undefined
  const {uri, space, repo, rkey} = parsed
  return {uri, space, repo, rkey}
}

export function isSpaceTileUri(input: string): boolean {
  return parseSpaceTileUri(input) !== undefined
}

/** A tile's at-URI with its repo as a DID: the form a tile is known by. */
export function canonicalTileUri(did: string, rkey: string): AtUriString {
  return `at://${did}/${TILE_COLLECTION}/${rkey}`
}

/**
 * The DID a tile URI names its repo by, undefined when it names it by handle
 * (or is no tile URI). A handle says whose tile it is only for as long as
 * its owner chooses: whoever answers for the name can answer one thing to
 * one question and another to the next. So nothing that decides whether a
 * tile runs, or which one, goes by a handle.
 *
 * Undefined for a tile in a space too: this is what makes a pointer in a
 * post or an install record one mu acts on, and those are not (see the
 * README, "Tiles in spaces"). `tileAuthorDid` (`author.ts`) knows both.
 */
export function tileUriDid(input: string): string | undefined {
  const repo = parseTileUri(input)?.repo
  return repo?.startsWith('did:') ? repo : undefined
}

/**
 * What is typed or pasted into a field without what is forgiven around an
 * address: whitespace, wrapping quotes or angle brackets, trailing
 * punctuation.
 */
function bareInput(input: string): string {
  return input.trim().replace(/^[<"'`]+|[>"'`.,;:!?]+$/g, '')
}

/**
 * The tile at-URI in something typed or pasted into a field: whitespace,
 * wrapping quotes or angle brackets and trailing punctuation are forgiven,
 * anything that is not one tile URI is not.
 */
export function tileUriFromInput(input: string): string | undefined {
  return parseTileUri(bareInput(input))?.uri
}

/**
 * The address of a tile in a space in something typed or pasted into a
 * field, forgiven the same things. A field that takes a tile to post asks
 * this to say why it does not take that one, rather than that it is no
 * address at all.
 */
export function spaceTileUriFromInput(input: string): string | undefined {
  return parseSpaceTileUri(bareInput(input))?.uri
}

/**
 * Every distinct tile at-URI in a piece of text, in order of appearance.
 * The address of a tile in a space is not one of them: it stays in the
 * text, since such a tile is not attached to a post.
 */
export function findTileUris(text: string): string[] {
  const found: string[] = []
  for (const match of text.matchAll(TILE_URI_IN_TEXT_RE)) {
    const uri = match[0].replace(/[.,;:!?]+$/, '')
    if (!found.includes(uri)) found.push(uri)
  }
  return found
}

/**
 * A piece of text without a tile at-URI that is in it, the gap closed: the
 * spaces before the address go with it, and so do the ones after it when it
 * began a line. The rest of the text is left exactly as it was.
 */
export function withoutTileUri(text: string, uri: string): string {
  const at = text.indexOf(uri)
  if (at === -1) return text
  const before = text.slice(0, at).replace(/[ \t]+$/, '')
  const after = text.slice(at + uri.length)
  const startsLine = before === '' || before.endsWith('\n')
  return before + (startsLine ? after.replace(/^[ \t]+/, '') : after)
}

/**
 * The first tile at-URI in text on its way into a post (pasted, or handed to
 * the composer by a compose intent, which is how a tile's own share button
 * names the tile), and that text without it. Undefined when it names no tile.
 *
 * The address comes out of the text because the tile's card says what it
 * would: no client shows an at-URI as a link, so left in, it is 60-odd
 * characters of the post that nobody can read or tap.
 */
export function takeTileUri(
  text: string,
): {uri: string; text: string} | undefined {
  const uri = findTileUris(text)[0]
  if (!uri) return undefined
  return {uri, text: withoutTileUri(text, uri)}
}
