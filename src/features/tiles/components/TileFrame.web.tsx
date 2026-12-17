import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {type SizeLimits} from '@dasl/tile-lexicon'
import {type Tile, type TileErrorEvent} from '@dasl/tile-loader'
import {tileLinks} from '@dasl/tile-loader/link'
import {tileSize, type TileSizeControl} from '@dasl/tile-loader/size'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {useOpenTileLink} from '../actions'

/**
 * A loaded tile, running in the page: the one place the web build puts a
 * tile's frame in the document, shared by the post embed and the page an
 * installed tile runs on.
 *
 * The loader hands back a DOM iframe (the dock, which frames the tile's own
 * origin), so it is mounted into a plain div. The frame fills that div, whose
 * height React keeps in step with the width, so a resize never remounts (and
 * so reloads) the tile. Unmounting closes the tile: its runtime gets a moment
 * to unregister its worker and have its origin wiped, where the frame is
 * still in the document to do it, and the loader lets go of the frame either
 * way, so that nothing of a tile that was shown and put away is kept.
 *
 * The size protocol (https://dasl.ing/tp-size.html) runs over the same
 * frame. React owns the box, so the loader only passes on what the tile asks
 * for (`apply: false`, `onAsk`); the height that comes of it is the parent's
 * to decide, and the loader tells the tile the size it really has whenever
 * the box changes.
 *
 * A tile whose frame was not handed the tile gets a notice in its place. The
 * runtime tries twice and shows nothing if both fail (`frame`, see the
 * loader's `error` event), so that what a browser puts there (Firefox's own
 * message about a page that refuses to be embedded, after the page was
 * reloaded past its cache) is never what the user is left with. Loading the
 * page again is what gets the tile back, so the notice offers that.
 */
export function TileFrame({
  tile,
  title,
  height,
  limits,
  onAsk,
  onLoadError,
}: {
  tile: Tile
  /** The frame's accessible name. */
  title: string
  height: number
  /** mu's limits on the tile's size, which its requests are answered with. */
  limits: SizeLimits
  /** The running tile asks for a height, in CSS pixels. */
  onAsk: (height: number) => void
  /**
   * Something of the tile could not be had, so it does not start: the
   * `TileLoadError` that says why. Only a tile the AT loader made says this
   * (one in a space, `spaceLoader.web.ts`): it fetches everything the tile
   * lists once the tile is in its frame, and before it runs.
   */
  onLoadError?: (error: unknown) => void
}) {
  const openTileLink = useOpenTileLink()
  /*
   * The latest of what the frame's callbacks use sits in refs, so that the
   * effect that mounts the frame (and would reload the tile if it reran)
   * depends on the tile alone.
   */
  const openTileLinkRef = useRef(openTileLink)
  const onAskRef = useRef(onAsk)
  const onLoadErrorRef = useRef(onLoadError)
  useEffect(() => {
    openTileLinkRef.current = openTileLink
    onAskRef.current = onAsk
    onLoadErrorRef.current = onLoadError
  })
  const hostRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLIFrameElement | null>(null)
  const titleRef = useRef(title)
  const sizerRef = useRef<TileSizeControl | null>(null)
  // The tile whose frame the runtime could not get the tile into, if any.
  const [unframed, setUnframed] = useState<Tile | null>(null)
  const {minWidth, maxWidth, minHeight, maxHeight} = limits

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const frame = tile.renderContent()
    frame.style.height = '100%'
    frame.title = titleRef.current
    frameRef.current = frame
    /*
     * A credentialless frame (Chromium) gets a cookie jar and storage of its
     * own, emptied with the page: nothing a tile left on an earlier visit is
     * sent with its requests, and any cookie it sets, for whatever domain,
     * stays in there. Tile origins are on a site of their own
     * (`TILES_LOAD_DOMAIN`), away from mu.social, so mu's cookies were never
     * theirs to see. Other browsers ignore the attribute.
     */
    ;(frame as HTMLIFrameElement & {credentialless?: boolean}).credentialless =
      true
    host.replaceChildren(frame)
    const sizer = tileSize(tile, frame, {
      apply: false,
      onRequest: want => {
        if (want.height) onAskRef.current(want.height)
      },
    })
    sizerRef.current = sizer
    /*
     * A tile opens no window and navigates nothing but itself. A link out of
     * it is a request (https://dasl.ing/tp-link.html), and ours to open or
     * not (`useOpenTileLink`). A request nobody clicked for is refused.
     * The tile is not told what the user decided.
     */
    const links = tileLinks(tile, {
      open: (url, {activated}) => {
        if (!activated) return false
        openTileLinkRef.current(url.href)
      },
    })
    /*
     * `frame`: the runtime could not put the tile in its frame, in two tries.
     * An `error` that carries one (`TileLoadErrorEvent`) is the loader's:
     * the tile could not all be fetched, and was not started.
     */
    const onError = (ev: Event) => {
      if ((ev as TileErrorEvent).reason === 'frame') setUnframed(tile)
      const {error} = ev as Event & {error?: unknown}
      if (error !== undefined) onLoadErrorRef.current?.(error)
    }
    tile.addEventListener('error', onError)
    return () => {
      sizerRef.current = null
      frameRef.current = null
      sizer.stop()
      links.stop()
      tile.removeEventListener('error', onError)
      void tile.close()
    }
  }, [tile])

  // A new name is only a new name: the frame keeps running under it.
  useEffect(() => {
    titleRef.current = title
    if (frameRef.current) frameRef.current.title = title
  }, [title])

  /*
   * The limits follow the column and the window, so the tile is told of them
   * whenever either changes (and when it first runs): they are what its
   * requests are answered with.
   */
  useEffect(() => {
    sizerRef.current?.setLimits({minWidth, maxWidth, minHeight, maxHeight})
  }, [tile, minWidth, maxWidth, minHeight, maxHeight])

  return (
    <div style={{position: 'relative', width: '100%', height}}>
      <div ref={hostRef} style={{width: '100%', height: '100%'}} />
      {unframed === tile && <ReloadNotice />}
    </div>
  )
}

/** In the tile's place, when the tile could not be put there. */
function ReloadNotice() {
  const t = useTheme()
  const {t: l} = useLingui()
  return (
    <View
      testID="tileReloadNotice"
      style={[
        a.absolute,
        a.inset_0,
        a.align_center,
        a.justify_center,
        a.gap_md,
        a.p_lg,
        t.atoms.bg_contrast_25,
      ]}>
      <Text style={[a.text_md, a.font_semi_bold, a.text_center]}>
        <Trans>This mini didn't load</Trans>
      </Text>
      <Text
        style={[
          a.text_sm,
          a.leading_snug,
          a.text_center,
          t.atoms.text_contrast_medium,
        ]}>
        <Trans>Reloading the page should bring it back.</Trans>
      </Text>
      <Button
        testID="tileReloadBtn"
        label={l`Reload the page`}
        size="small"
        color="primary"
        onPress={() => window.location.reload()}>
        <ButtonText>
          <Trans>Reload the page</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
