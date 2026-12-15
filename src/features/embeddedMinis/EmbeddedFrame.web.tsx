import {useTheme} from '#/alf'
import {type EmbeddedMini} from './config'

/**
 * An embedded mini in a frame, on the web.
 *
 * The frame's `color-scheme` is set to the app's theme: an embedded page's
 * `prefers-color-scheme` follows it, so the mini goes light or dark with the
 * app without anything being passed to it.
 */
export function EmbeddedFrame({
  mini,
  title,
  height,
  onLoad,
}: {
  mini: EmbeddedMini
  title: string
  /** A CSS length: the room under the header. */
  height: string
  onLoad: () => void
  onError: () => void
}) {
  const t = useTheme()
  return (
    <iframe
      data-testid="embeddedMiniFrame"
      title={title}
      src={mini.url}
      onLoad={onLoad}
      /*
       * Its own origin, so that it keeps what it saves (Journeys: places
       * and language, Weather: places and units); popups, because its
       * links elsewhere open in a new tab.
       */
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
      allow={
        mini.asksLocation
          ? 'clipboard-write; web-share; geolocation'
          : 'clipboard-write; web-share'
      }
      referrerPolicy="no-referrer"
      style={{
        display: 'block',
        width: '100%',
        height,
        border: 0,
        colorScheme: t.scheme === 'dark' ? 'dark' : 'light',
      }}
    />
  )
}
