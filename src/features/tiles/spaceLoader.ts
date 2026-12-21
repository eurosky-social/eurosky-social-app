import {type Tile, type TileLoadOptions} from '@dasl/tile-loader'

import {type TileViewer} from './space'

/**
 * A tile in a space only loads on the web (`spaceLoader.web.ts`): on iOS and
 * Android a tile runs in a WebView on a hosted page, which has no way to be
 * given the viewer's credentials yet. Nothing here calls this
 * (`SPACE_TILES_SUPPORTED` is asked first).
 */
export function loadSpaceTile(
  _uri: string,
  _viewer: TileViewer,
  _options?: TileLoadOptions,
): Promise<Tile> {
  return Promise.reject(
    new Error('Tiles in spaces can only be loaded on the web'),
  )
}
