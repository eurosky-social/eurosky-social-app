/**
 * A cover's address at a size fit for where it is drawn.
 *
 * Feeds name one cover, at the 3000 pixels square that podcast directories
 * ask for: megabytes of image for a thumbnail. Worse, DW's server stops
 * sending its 3000 pixel file part-way through, so the cover draws with its
 * lower half missing. Where a publisher's image server is known to offer
 * smaller versions of the same picture, ask for one of those. Any other
 * address is returned as it is.
 *
 * `size` is the drawn size in points; twice that is requested, for dense
 * screens.
 */
export function coverUrl(
  url: string | undefined,
  size: number,
): string | undefined {
  if (!url) return undefined
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  const large = size * 2 > 640

  switch (parsed.hostname) {
    case 'static.dw.com': {
      // `/image/<id>_<format>.png`: 803 is 575 pixels square, 804 is 767.
      const m = parsed.pathname.match(/^(\/image\/\d+)_\d+(\.\w+)$/)
      if (m) parsed.pathname = `${m[1]}_${large ? 804 : 803}${m[2]}`
      break
    }
    case 'ichef.bbci.co.uk': {
      const dimension = large ? 960 : 640
      parsed.pathname = parsed.pathname.replace(
        /^\/images\/ic\/\d+x\d+\//,
        `/images/ic/${dimension}x${dimension}/`,
      )
      break
    }
    case 'images.tagesschau.de': {
      if (parsed.searchParams.has('width')) {
        parsed.searchParams.set('width', large ? '1280' : '640')
      }
      break
    }
    default:
      return url
  }
  return parsed.toString()
}
