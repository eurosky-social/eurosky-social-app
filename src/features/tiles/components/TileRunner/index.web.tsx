import {useEffect, useRef, useState} from 'react'
import {useWindowDimensions, View} from 'react-native'
import {type Tile} from '@dasl/tile-loader'

import {atoms as a} from '#/alf'
import {Loader} from '#/components/Loader'
import {TILE_APP_CHROME} from '../../constants'
import {getTileMothership} from '../../mothership'
import {tileHeight, tileLimits} from '../../sizing'
import {TileFrame} from '../TileFrame'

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
 */
export function TileRunner({
  uri,
  title,
  chrome = TILE_APP_CHROME,
  fill,
  onError,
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
  onError: (message: string) => void
}) {
  const [loaded, setLoaded] = useState<Tile | null>(null)
  const [width, setWidth] = useState(0)
  // The height the running tile last asked for, over the size protocol.
  const [asked, setAsked] = useState<number | undefined>()
  const {height: viewportHeight} = useWindowDimensions()
  const own = tileLimits(width, viewportHeight, chrome)
  const limits = fill ? {...own, minHeight: fill, maxHeight: fill} : own
  const height = tileHeight(loaded?.manifest.sizing, width, asked, limits)
  const onErrorRef = useRef(onError)
  useEffect(() => {
    onErrorRef.current = onError
  })

  useEffect(() => {
    let live = true
    getTileMothership()
      .loadTile(uri)
      .then(tile => {
        // Loaded after its page was left: not shown, so not left running.
        if (!live) {
          if (tile) void tile.close()
          return
        }
        if (!tile) throw new Error(`No loader matched ${uri}`)
        setLoaded(tile)
      })
      .catch((e: unknown) => {
        if (live) onErrorRef.current(e instanceof Error ? e.message : String(e))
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
        />
      ) : (
        <View style={[a.align_center, a.justify_center, {height}]}>
          <Loader size="xl" />
        </View>
      )}
    </View>
  )
}
