import {useMemo, useRef} from 'react'
import {WebView, type WebViewNavigation} from 'react-native-webview'
import {type ShouldStartLoadRequest} from 'react-native-webview/lib/WebViewTypes'

// EUROSKY: the allowlist follows the sign-up's service, see captchaHosts.ts
import {getCaptchaAllowedHosts, isCaptchaUrlAllowed} from './captchaHosts'
import {type CaptchaWebViewProps} from './CaptchaWebView.shared'

function safeHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return 'unparseable'
  }
}

export function CaptchaWebView({
  url,
  stateParam,
  state,
  onSuccess,
  onError,
  onBlockedLoad,
}: CaptchaWebViewProps) {
  const redirectHost = useMemo(() => {
    if (!state?.serviceUrl) return 'bsky.app'

    return state?.serviceUrl &&
      new URL(state?.serviceUrl).host === 'staging.bsky.dev'
      ? 'app.staging.bsky.dev'
      : 'bsky.app'
  }, [state?.serviceUrl])

  // EUROSKY: allow the sign-up's own service host instead of a fixed list
  const allowedHosts = getCaptchaAllowedHosts({
    serviceUrl: state?.serviceUrl,
    redirectHost,
  })

  const wasSuccessful = useRef(false)

  const onShouldStartLoadWithRequest = (event: ShouldStartLoadRequest) => {
    const host = safeHost(event.url)
    const allowed = isCaptchaUrlAllowed(event.url, allowedHosts)

    /*
     * iOS routes subframe navigations through this handler and cancels them if
     * we return false; Android's shouldOverrideUrlLoading only ever sees the
     * main frame. Report what we refuse so we can tell whether the allowlist is
     * silently breaking hCaptcha's challenge on iOS.
     * TODO Behavior is intentionally unchanged here - the fix is gated on this
     * data. -dsb
     */
    if (!allowed) {
      onBlockedLoad?.(host, event.isTopFrame)
    }

    return allowed
  }

  const onNavigationStateChange = (e: WebViewNavigation) => {
    if (wasSuccessful.current) return

    const urlp = new URL(e.url)
    if (urlp.host !== redirectHost || urlp.pathname === '/gate/signup') return

    const code = urlp.searchParams.get('code')
    if (urlp.searchParams.get('state') !== stateParam || !code) {
      onError({reason: 'state-mismatch', host: urlp.host})
      return
    }

    /*
     * Report success synchronously. The parent swaps this view for a spinner
     * as soon as it hears about it, so anything deferred from in here (e.g. a
     * timer) would be torn down with the view before it could fire.
     */
    wasSuccessful.current = true
    onSuccess(code)
  }

  return (
    <WebView
      source={{uri: url}}
      javaScriptEnabled
      style={{
        flex: 1,
        backgroundColor: 'transparent',
        borderRadius: 10,
      }}
      onShouldStartLoadWithRequest={onShouldStartLoadWithRequest}
      onNavigationStateChange={onNavigationStateChange}
      scrollEnabled={false}
      onError={e => {
        onError({
          reason: 'webview-error',
          host: safeHost(e.nativeEvent.url),
          cause: e.nativeEvent,
        })
      }}
      onHttpError={e => {
        onError({
          reason: 'http-error',
          host: safeHost(e.nativeEvent.url),
          statusCode: e.nativeEvent.statusCode,
          cause: e.nativeEvent,
        })
      }}
    />
  )
}
