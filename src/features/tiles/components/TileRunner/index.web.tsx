import {useEffect, useRef, useState} from 'react'
import {useWindowDimensions, View} from 'react-native'
import {type Tile} from '@dasl/tile-loader'

import {atoms as a} from '#/alf'
import {Loader} from '#/components/Loader'
import {TILE_APP_CHROME} from '../../constants'
import {isSpaceTileUri} from '../../detect'
import {type TileManifest} from '../../manifest'
import {getTileMothership} from '../../mothership'
import {tileHeight, tileLimits} from '../../sizing'
import {useTileViewer} from '../../space'
import {loadSpaceTile} from '../../spaceLoader'
import {TileFrame} from '../TileFrame'

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/**
 * A tile running by itself, outside any post: the page of an installed tile
 * (`screens/TileAppScreen.tsx`). It loads the tile and frames it across the
 * column it is given, at the height the tile's manifest and its requests
 * over the size protocol come to, within what the window leaves once the
 * page's own chrome is counted.
 *
 * Whether the tile may run at all (tiles are not paused, its author is
 * verified) is the caller's to settle before mounting this. Give it a `key`
 * per tile: it loads the one it was mounted with.
 *
 * A tile in a space (`at:space/…`) is loaded for whoever is signed in when
 * this mounts (`loadSpaceTile`). Its resources are fetched once it is in its
 * frame, so it can still fail there, which `onError` is told the same way.
 */
export function TileRunner({
  uri,
  title,
  chrome = TILE_APP_CHROME,
  fill,
  onError,
  onLoaded,
}: {
  uri: string
  /** The frame's accessible name. */
  title: string
  /**
   * The room it leaves on screen for what is around it; that of the page of
   * an installed tile unless said otherwise.
   */
  chrome?: number
  /** A height it has to fill exactly, where it runs in a box of that size. */
  fill?: number
  /** `error` is what was thrown, for a caller that tells failures apart. */
  onError: (message: string, error?: unknown) => void
  /** The tile's record was read: what it says of itself. */
  onLoaded?: (manifest: TileManifest) => void
}) {
  const [loaded, setLoaded] = useState<Tile | null>(null)
  const [width, setWidth] = useState(0)
  // The height the running tile last asked for, over the size protocol.
  const [asked, setAsked] = useState<number | undefined>()
  const {height: viewportHeight} = useWindowDimensions()
  const own = tileLimits(width, viewportHeight, chrome)
  const limits = fill ? {...own, minHeight: fill, maxHeight: fill} : own
  const height = tileHeight(loaded?.manifest.sizing, width, asked, limits)
  const viewer = useTileViewer()
  const latest = useRef({onError, onLoaded, viewer})
  useEffect(() => {
    latest.current = {onError, onLoaded, viewer}
  })

  useEffect(() => {
    let live = true
    const loading: Promise<Tile | false> = isSpaceTileUri(uri)
      ? loadSpaceTile(uri, latest.current.viewer)
      : getTileMothership().loadTile(uri)
    loading
      .then(tile => {
        // Loaded after its page was left: not shown, so not left running.
        if (!live) {
          if (tile) void tile.close()
          return
        }
        if (!tile) throw new Error(`No loader matched ${uri}`)
        setLoaded(tile)
        latest.current.onLoaded?.(tile.manifest as TileManifest)
      })
      .catch((e: unknown) => {
        if (live) latest.current.onError(messageOf(e), e)
      })
    return () => {
      live = false
    }
  }, [uri])

  return (
    <View
      style={[a.w_full]}
      onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {loaded && width > 0 ? (
        <TileFrame
          tile={loaded}
          title={title}
          height={height}
          limits={limits}
          /*
           * What it asks for while it fills a box is about that box, and
           * would be the wrong height once it is out of it.
           */
          onAsk={want => {
            if (!fill) setAsked(want)
          }}
          onLoadError={e => latest.current.onError(messageOf(e), e)}
        />
      ) : (
        <View style={[a.align_center, a.justify_center, {height}]}>
          <Loader size="xl" />
        </View>
      )}
    </View>
  )
}
