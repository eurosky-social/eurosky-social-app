import {WebView} from 'react-native-webview'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {atoms as a} from '#/alf'
import {type EmbeddedMini} from './config'

/**
 * An embedded mini in a WebView, on iOS and Android.
 *
 * The WebView uses the app's default store, so that the mini keeps what it
 * saves between visits. It stays on the mini: a link that leads anywhere
 * else opens the way any link in the app does.
 */
export function EmbeddedFrame({
  mini,
  onLoad,
  onError,
}: {
  mini: EmbeddedMini
  title: string
  height: string
  onLoad: () => void
  onError: () => void
}) {
  const openLink = useOpenLink()
  const home = new URL(mini.url).origin
  return (
    <WebView
      testID="embeddedMiniFrame"
      source={{uri: mini.url}}
      style={[a.flex_1, a.bg_transparent]}
      javaScriptEnabled
      domStorageEnabled
      onLoadEnd={onLoad}
      onError={onError}
      onHttpError={onError}
      setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request => {
        let origin: string | undefined
        try {
          origin = new URL(request.url).origin
        } catch {}
        if (origin === home) return true
        if (!request.url.startsWith('https://')) return false
        void openLink(request.url)
        return false
      }}
    />
  )
}
