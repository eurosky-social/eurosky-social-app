import {
  type MaslSizing,
  type StoredMasl,
  type StoredResourceEntry,
} from '@dasl/tile-lexicon'

import {TILES_BLOB_URL} from './constants'

/** A tile's MASL manifest as stored in its AT record. */
export type TileManifest = StoredMasl

export type TileSizing = MaslSizing

/** The resource entry for a path, tolerating a missing or extra leading slash. */
export function tileResource(
  manifest: TileManifest,
  path: string,
): StoredResourceEntry | undefined {
  const resources = manifest.resources
  if (!resources) return undefined
  const alt = path.startsWith('/') ? path.slice(1) : `/${path}`
  return resources[path] ?? resources[alt]
}

/**
 * The CID a link carries, in either form it reaches us in: the raw JSON
 * `{$link}` of a record read straight off the wire, or the `Cid` instance the
 * lex client turns every `{$link}` into when it parses a response. A `Cid`
 * is recognised the way `@atproto/lex-data` itself does it, by its `bytes`;
 * its string form is the same base32 the JSON carried.
 */
function linkCid(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') return undefined
  if ('$link' in value && typeof value.$link === 'string') return value.$link
  if ('bytes' in value && value.bytes instanceof Uint8Array) {
    return (value as {toString(): string}).toString()
  }
  return undefined
}

/**
 * The CID of a resource, however the manifest spells its `src`: a bare
 * cid-link, or a blob ref whose `ref` is the link.
 */
export function tileResourceCid(
  manifest: TileManifest,
  path: string,
): string | undefined {
  const src: unknown = tileResource(manifest, path)?.src
  if (!src || typeof src !== 'object') return undefined
  return linkCid(src) ?? ('ref' in src ? linkCid(src.ref) : undefined)
}

/**
 * The URL of a blob of a repo: on the tile blob CDN when one is configured
 * (`/blob/<did>/<cid>`, which resolves the DID itself; see `services/tiles`),
 * otherwise `getBlob` on the PDS hosting the repo.
 */
export function tileBlobUrl(
  pds: string,
  did: string,
  cid: string,
  cdn: string = TILES_BLOB_URL,
): string {
  if (cdn) {
    // A DID keeps its colons: they are fine in a path, and stay readable.
    const path = `blob/${encodeURIComponent(did).replace(/%3A/gi, ':')}/${encodeURIComponent(cid)}`
    return new URL(path, cdn.endsWith('/') ? cdn : `${cdn}/`).toString()
  }
  const url = new URL('/xrpc/com.atproto.sync.getBlob', pds)
  url.searchParams.set('did', did)
  url.searchParams.set('cid', cid)
  return url.toString()
}

/** The blob URL of a tile's first screenshot, which the card uses. */
export function tileScreenshotUrl(
  manifest: TileManifest,
  pds: string,
  did: string,
  cdn: string = TILES_BLOB_URL,
): string | undefined {
  const src = manifest.screenshots?.[0]?.src
  if (!src) return undefined
  const cid = tileResourceCid(manifest, src)
  return cid ? tileBlobUrl(pds, did, cid, cdn) : undefined
}

/** The largest side a `sizes` value declares; `any` (a vector) beats them all. */
function declaredIconSize(sizes: string | undefined): number {
  if (!sizes) return 0
  let best = 0
  for (const size of sizes.toLowerCase().split(/\s+/)) {
    if (size === 'any') return Infinity
    const match = /^(\d+)x(\d+)$/.exec(size)
    if (match) best = Math.max(best, Number(match[1]), Number(match[2]))
  }
  return best
}

/** What a manifest says is an SVG: the type of the resource, or of the icon. */
const SVG_TYPE = /^\s*image\/svg\+xml\s*(?:;|$)/i

/**
 * Whether an icon is an SVG, by what the manifest says of it: the
 * `content-type` of its resource or the `type` of the icon entry, and its
 * file name when neither is given. The type a PDS stored the blob under is
 * not asked: publishers get it wrong often enough (`application/octet-stream`)
 * that it decides nothing.
 */
function isSvgIcon(
  manifest: TileManifest,
  icon: {src: string; type?: unknown},
): boolean {
  const declared = [
    tileResource(manifest, icon.src)?.['content-type'],
    icon.type,
  ]
    .filter((type): type is string => typeof type === 'string')
    .filter(type => type.trim() !== '')
  if (declared.length > 0) return declared.some(type => SVG_TYPE.test(type))
  return /\.svg$/i.test(icon.src.split(/[?#]/)[0])
}

export type TileIconSource = {
  /** The blob URL of the icon. */
  url: string
  /**
   * The icon is an SVG. It is never handed to an image element by its URL
   * (see `icon.ts`), so this is what tells the two kinds apart.
   */
  svg: boolean
}

/**
 * A tile's icon: the biggest one its manifest declares, a monochrome mask
 * only when there is nothing else (it is meant to be tinted, not shown).
 * Undefined when the manifest has no icon among its resources.
 */
export function tileIcon(
  manifest: TileManifest,
  pds: string,
  did: string,
  cdn: string = TILES_BLOB_URL,
): TileIconSource | undefined {
  const icons = [...(manifest.icons ?? [])]
    .filter(icon => typeof icon?.src === 'string')
    .sort((x, y) => {
      const mono =
        Number(x.purpose === 'monochrome') - Number(y.purpose === 'monochrome')
      return mono || declaredIconSize(y.sizes) - declaredIconSize(x.sizes)
    })
  for (const icon of icons) {
    const cid = tileResourceCid(manifest, icon.src)
    if (cid) {
      return {
        url: tileBlobUrl(pds, did, cid, cdn),
        svg: isSvgIcon(manifest, icon),
      }
    }
  }
  return undefined
}

/** The blob URL of a tile's icon (`tileIcon`), whatever kind it is. */
export function tileIconUrl(
  manifest: TileManifest,
  pds: string,
  did: string,
  cdn: string = TILES_BLOB_URL,
): string | undefined {
  return tileIcon(manifest, pds, did, cdn)?.url
}

/**
 * How much a tile weighs: the bytes of all its resources, as its manifest's
 * blob references give them. Undefined when none of them says, as in a
 * manifest whose resources are bare links.
 */
export function tileTotalBytes(manifest: TileManifest): number | undefined {
  let total = 0
  let known = false
  for (const entry of Object.values(manifest.resources ?? {})) {
    const src: unknown = entry?.src
    if (!src || typeof src !== 'object' || !('size' in src)) continue
    const size = Number(src.size)
    if (Number.isFinite(size) && size > 0) {
      total += size
      known = true
    }
  }
  return known ? total : undefined
}

const HEX_COLOUR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/**
 * The colour a tile gives for itself (its `theme_color`, or else its
 * `background_color`), when it is a plain hex one: what stands behind its
 * icon where a screenshot would be and there is none.
 */
export function tileColour(manifest: TileManifest): string | undefined {
  for (const colour of [manifest.theme_color, manifest.background_color]) {
    if (typeof colour === 'string' && HEX_COLOUR.test(colour.trim())) {
      return colour.trim()
    }
  }
  return undefined
}
