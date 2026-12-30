import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'

/**
 * SVG icons.
 *
 * A tile's icon may be an SVG, and an SVG is a document: handed to a browser
 * as a page it runs its scripts. Two things keep that from happening.
 *
 * It is only ever shown as an image (`expo-image`: an `<img>` on the web,
 * the platform's SVG decoder on iOS and Android). An SVG drawn as an image
 * runs no script, loads nothing from elsewhere and answers no pointer: it is
 * a picture and nothing more.
 *
 * And it is given to the image as a `data:` URI made from its bytes, not by
 * its address. That is first of all what makes it show at all: an image
 * element only draws an SVG served as `image/svg+xml`, and a blob comes back
 * under whatever type its publisher uploaded it with, often
 * `application/octet-stream`. It is also the safer handle: if the image is
 * opened by itself ("open image in new tab"), a `data:` document has an
 * origin of its own, with none of mu's cookies or storage in reach, where a
 * `blob:` URL made here would be a page of mu's own origin.
 */

/** The largest SVG taken for an icon. An icon is small; this is generous. */
export const MAX_SVG_ICON_BYTES = 256 * 1024

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/** Base64 of some bytes, written out so that it is the same on every platform. */
export function base64(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = bytes[i + 1]
    const b2 = bytes[i + 2]
    out += B64[b0 >> 2]
    out += B64[((b0 & 3) << 4) | ((b1 ?? 0) >> 4)]
    out += b1 === undefined ? '=' : B64[((b1 & 15) << 2) | ((b2 ?? 0) >> 6)]
    out += b2 === undefined ? '=' : B64[b2 & 63]
  }
  return out
}

/*
 * The start of an SVG file: an optional XML declaration, comments and a
 * doctype, then the root element. Read off the first bytes as Latin-1, which
 * is enough for what is all ASCII in any encoding an icon comes in.
 */
const SVG_START =
  /^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE[^>[]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i

/** Whether some bytes are an SVG file, by how they begin. */
export function looksLikeSvg(bytes: Uint8Array): boolean {
  // A UTF-8 byte order mark is allowed before the first character.
  const start =
    bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0
  let head = ''
  const end = Math.min(bytes.length, start + 4096)
  for (let i = start; i < end; i++) head += String.fromCharCode(bytes[i])
  return SVG_START.test(head)
}

/**
 * The `data:` URI of an SVG, for an image element. Undefined for bytes that
 * are not an SVG, or too many of them.
 */
export function svgDataUri(bytes: Uint8Array): string | undefined {
  if (bytes.length === 0 || bytes.length > MAX_SVG_ICON_BYTES) return undefined
  if (!looksLikeSvg(bytes)) return undefined
  return `data:image/svg+xml;base64,${base64(bytes)}`
}

/** Fetches an SVG icon and returns it as a `data:` URI. Throws if it cannot. */
export async function fetchSvgIcon(url: string): Promise<string> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15e3)
  try {
    const res = await fetch(url, {signal: controller.signal})
    if (!res.ok) throw new Error(`${res.status} for the icon`)
    const length = Number(res.headers.get('content-length'))
    if (length > MAX_SVG_ICON_BYTES) throw new Error('The icon is too large')
    const uri = svgDataUri(new Uint8Array(await res.arrayBuffer()))
    if (!uri) throw new Error('The icon is not an SVG, or is too large')
    return uri
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * An SVG icon as a `data:` URI, fetched once and kept: a blob's address
 * names its bytes (it ends in their CID), so it never needs asking again.
 */
export function useSvgIconQuery(url: string | undefined) {
  return useQuery({
    queryKey: createQueryKey('tile-icon-svg', {url: url ?? ''}),
    queryFn: () => fetchSvgIcon(url!),
    enabled: !!url,
    staleTime: STALE.INFINITY,
  })
}
