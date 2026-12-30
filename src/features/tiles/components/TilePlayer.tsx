import {useEffect, useMemo, useRef, useState} from 'react'
import {type StyleProp, View, type ViewStyle} from 'react-native'
import {Gesture, GestureDetector} from 'react-native-gesture-handler'
import {WebView, type WebViewMessageEvent} from 'react-native-webview'
import {type ShouldStartLoadRequest} from 'react-native-webview/lib/WebViewTypes'
import {parseTileHostEvent, type TileHostLimits} from '@dasl/tile-host/messages'

import {atoms as a} from '#/alf'
import {Loader} from '#/components/Loader'
import OwnTouchesView from '../../../../modules/expo-bluesky-swiss-army/src/OwnTouchesView'
import {TILES_AVAILABLE} from '../availability'
import {
  isOnTileHostOrigin,
  tileHostLimitsMessage,
  tileHostOrigin,
  tileHostUrl,
} from '../host'
import {type TileSizing} from '../sizing'

/**
 * How long the hosted page gets to say the tile has loaded. Past this the
 * player gives up and reports an error, so that a page that never gets
 * there (no service worker for it, a host that does not answer) ends in the
 * notice that the tile could not be loaded, not in a spinner for good.
 */
export const TILE_LOAD_TIMEOUT_MS = 45e3

/**
 * A tile running on native: a WebView on the hosted page (`@dasl/tile-host`)
 * that runs the loader, sandbox and all. The page reports the manifest's
 * requested size, the sizes the tile asks for as it runs, readiness and
 * errors over the message bridge, and is told mu's limits on the tile's size.
 * Messages are only taken from the host page itself, not from the frames
 * under it.
 * A link out of the tile comes up the same way, as a request (`onLink`): the
 * tile opens nothing itself, and nothing is opened from here either.
 */
export function TilePlayer(props: React.ComponentProps<typeof Player>) {
  // No WebView for a tile in a build without tiles (`availability.ts`).
  if (!TILES_AVAILABLE) return null
  return <Player {...props} />
}

function Player({
  uri,
  height,
  limits,
  onSizing,
  onSize,
  onLink,
  onLoad,
  onError,
  style,
}: {
  uri: string
  height: number
  /**
   * mu's limits on the tile's size (`tileLimits`). The page is told them, as
   * soon as it is up and whenever they change, and passes them on to the tile.
   */
  limits?: TileHostLimits
  /** The manifest's requested size, once known. */
  onSizing?: (sizing: TileSizing | undefined) => void
  /**
   * The running tile asks for a size (https://dasl.ing/tp-size.html), in CSS
   * pixels, either dimension possibly absent. The parent decides the height
   * and passes it back as `height`; the page tells the tile what it got.
   */
  onSize?: (want: {width?: number; height?: number}) => void
  /**
   * The tile asks for a link to be opened (https://dasl.ing/tp-link.html):
   * the user followed one in it, or it asked from script. `activated` is
   * false when the user had not just touched the tile. The address is the
   * tile's to choose: show it before opening anything.
   */
  onLink?: (url: string, activated: boolean) => void
  onLoad?: () => void
  onError?: (message: string) => void
  style?: StyleProp<ViewStyle>
}) {
  const [ready, setReady] = useState(false)
  const onErrorRef = useRef(onError)
  useEffect(() => {
    onErrorRef.current = onError
  })
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => {
      onErrorRef.current?.('The tile did not load in time')
    }, TILE_LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [ready])
  const source = tileHostUrl(uri)
  const hostOrigin = tileHostOrigin()
  /*
   * `WebView<P>` is `Component<WebViewProps & P>` with P undefined by default,
   * which leaves it no props at all once a ref pins P: hence the `object`.
   */
  const webViewRef = useRef<WebView<object>>(null)
  /*
   * The page listens from the moment its script runs, and announces itself
   * with `manifest`, its first message: nothing is sent before that. The
   * message is a string so that the effect only runs when a limit changes.
   */
  const [listening, setListening] = useState(false)
  const limitsMessage = limits ? tileHostLimitsMessage(limits) : undefined
  useEffect(() => {
    if (!listening || !limitsMessage) return
    webViewRef.current?.postMessage(limitsMessage)
  }, [listening, limitsMessage])

  const onMessage = (e: WebViewMessageEvent) => {
    /*
     * Only the host page speaks for the tile. The bridge can be reached from
     * every frame in the WebView, the tile's own included, and a tile could
     * post what the host page would: a link request that claims a tap, say.
     * Each message comes with where it was sent from (the sending frame's
     * URL on iOS, its origin on Android), so one from anywhere but the host
     * page's origin is dropped. Tiles run on origins of their own, never on
     * the host page's.
     */
    if (!isOnTileHostOrigin(e.nativeEvent.url, hostOrigin)) {
      if (__DEV__) {
        console.warn(
          'tiles: dropped a message from a frame that is not the host page',
          e.nativeEvent.url,
        )
      }
      return
    }
    const event = parseTileHostEvent(e.nativeEvent.data)
    if (!event) return
    switch (event.event) {
      case 'manifest':
        setListening(true)
        onSizing?.(event.sizing)
        break
      case 'size':
        onSize?.({width: event.width, height: event.height})
        break
      case 'link':
        onLink?.(event.url, event.activated)
        break
      case 'load':
        setReady(true)
        onLoad?.()
        break
      case 'error':
        onError?.(event.message)
        break
      default:
        // title and protocol messages: nothing to do with them yet.
        break
    }
  }

  /*
   * Only the host page belongs in the top frame. The frames under it are
   * left alone; a top-level navigation anywhere else has no business
   * happening (a tile opens no window and navigates nothing but itself),
   * and is not followed. Links out of a tile arrive as `link` events.
   */
  /*
   * A touch that starts in the tile is the tile's, for as long as it lasts:
   * a drag in it (a game's paddle, a map, a slider) must not scroll the feed
   * the tile sits in, nor pull the drawer out, as it would otherwise: the
   * WebView does not scroll itself, so the list around it would take the
   * drag. This tells the gesture system that the WebView has the touch from
   * its start and may not be interrupted. As in a browser, a page is then
   * scrolled from beside the tile, not from on it.
   *
   * That holds on Android. On iOS the gesture library only honors it for
   * native controls such as buttons, not for a WebView, so there the
   * OwnTouchesView around it does the same in native code.
   */
  const ownTouches = useMemo(
    () =>
      Gesture.Native().shouldActivateOnStart(true).disallowInterruption(true),
    [],
  )

  const onShouldStartLoadWithRequest = (req: ShouldStartLoadRequest) => {
    if (!req.isTopFrame) return true
    if (isOnTileHostOrigin(req.url, hostOrigin)) return true
    return false
  }

  return (
    <View style={[a.w_full, {height}, style]}>
      <OwnTouchesView style={[a.flex_1]}>
        <GestureDetector gesture={ownTouches}>
          <View style={[a.flex_1]} collapsable={false}>
            <WebView
              ref={webViewRef}
              source={{uri: source}}
              style={[a.flex_1, a.bg_transparent]}
              javaScriptEnabled
              domStorageEnabled
              onMessage={onMessage}
              onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
              onOpenWindow={() => {}}
              setSupportMultipleWindows
              /*
               * iOS only gives service workers, which the tile runtime needs, to
               * app-bound domains; the host's domain is listed in app.config.js.
               */
              limitsNavigationsToAppBoundDomains
              /*
               * A jar of cookies of its own, gone with the WebView. The host page
               * is the top page here, so the tiles' cookies are first-party: a
               * tile could leave a jar large enough that Bunny refuses every later
               * request to the tiles' hosts, the host page's own included, and the
               * default store would keep it across launches. On iOS each tile's
               * WebView gets a store of its own that is never written to disk; on
               * Android, where the jar is the app's, its cookies are removed each
               * time a tile's WebView starts (those of the other WebViews too:
               * embedded players, the sign-up captcha).
               */
              incognito
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction={false}
              allowsFullscreenVideo
              scrollEnabled={false}
              bounces={false}
              nestedScrollEnabled
              pullToRefreshEnabled={false}
              webviewDebuggingEnabled={__DEV__}
              onError={e => onError?.(e.nativeEvent.description)}
              onHttpError={e =>
                onError?.(
                  `${e.nativeEvent.statusCode} from ${e.nativeEvent.url}`,
                )
              }
              /*
               * The system can end the process a WebView's page runs in (out
               * of memory, a crash in it). What is left is an empty box:
               * report it, so that it ends in the notice that the tile could
               * not be loaded.
               */
              onRenderProcessGone={() => onError?.('The tile stopped running')}
              onContentProcessDidTerminate={() =>
                onError?.('The tile stopped running')
              }
            />
          </View>
        </GestureDetector>
      </OwnTouchesView>
      {!ready && (
        <View
          pointerEvents="none"
          style={[
            a.align_center,
            a.justify_center,
            {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0},
          ]}>
          <Loader size="xl" />
        </View>
      )}
    </View>
  )
}
