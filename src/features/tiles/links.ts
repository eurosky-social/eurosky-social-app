import {isInvalidHandle} from '#/lib/strings/handles'
import {isBskyAppUrl} from '#/lib/strings/url-helpers'
import {TILE_COLLECTION, TILES_BLOB_URL} from './constants'
import {isTileUri} from './detect'

/**
 * The address a tile's card links to: the post it sits in, by way of the
 * tiles host when there is one (`TILES_BLOB_URL`, whose script answers a
 * post's path with a redirect to the same path on the app, see
 * `services/tiles`).
 *
 * Not the post's own address, because of the mu apps. They open a link to the
 * app's own host as one of their screens, so an app that cannot run tiles
 * (every build before tiles, which only a store release replaces) would open
 * the post the card sits in, which shows the card again. A link to another
 * host goes to the browser, and from there to the post's page on the web,
 * where the tile plays. Other clients just follow one redirect more.
 */
export function tileCardLink(
  postUrl: string,
  tilesHost: string = TILES_BLOB_URL,
): string {
  if (!tilesHost) return postUrl
  try {
    return `${new URL(tilesHost).origin}${new URL(postUrl).pathname}`
  } catch {
    return postUrl
  }
}

/**
 * How a tile's author is named in the address of the tile's page: by handle
 * when there is a good one, and by DID otherwise (`handle.invalid` names
 * nobody).
 */
export function tileAppAuthorName(author: {
  did: string
  handle?: string
}): string {
  return author.handle && !isInvalidHandle(author.handle)
    ? author.handle
    : author.did
}

/**
 * The path of the page a tile runs on by itself, outside any post:
 * `/<author>/app/<rkey>`, the author as `tileAppAuthorName` has it. The
 * route is `TileApp` (`routes.ts`).
 */
export function makeTileAppLink(
  author: {did: string; handle?: string},
  rkey: string,
): string {
  const name = tileAppAuthorName(author)
  return `/${encodeURIComponent(name).replace(/%3A/gi, ':')}/app/${encodeURIComponent(rkey)}`
}

/** The tile a `TileApp` route names: its author (handle or DID) and record key. */
export function tileUriFromAppRoute(name: string, rkey: string): string {
  return `at://${name}/${TILE_COLLECTION}/${rkey}`
}

/**
 * The tile a link to a tile's own page names (`makeTileAppLink` on one of
 * our web hosts, the link "Copy link" hands out), as an at-URI by whatever
 * the link names the author by. Undefined for any other link.
 */
export function tileUriFromAppLink(url: string): string | undefined {
  if (!isBskyAppUrl(url)) return undefined
  try {
    const match = /^\/([^/]+)\/app\/([^/]+)\/?$/.exec(new URL(url).pathname)
    if (!match) return undefined
    const uri = tileUriFromAppRoute(
      decodeURIComponent(match[1]),
      decodeURIComponent(match[2]),
    )
    return isTileUri(uri) ? uri : undefined
  } catch {
    return undefined
  }
}

/**
 * What a link to our own compose intent (`/intent/compose` on one of our
 * web hosts) asks the composer to open with, undefined for any other link.
 * Only the words and the at-URI: the intent's file fields are for the app's
 * own share extension, and no page gets to name files on the device.
 */
export function composeIntentFromLink(
  url: string,
): {text: string | null; atUri: string | null} | undefined {
  if (!isBskyAppUrl(url)) return undefined
  try {
    const urlp = new URL(url)
    if (!/^\/intent\/compose\/?$/.test(urlp.pathname)) return undefined
    return {
      text: urlp.searchParams.get('text'),
      atUri: urlp.searchParams.get('at-uri'),
    }
  } catch {
    return undefined
  }
}
