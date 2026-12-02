/*
 * EUROSKY: the hosts the native captcha WebView may load. Upstream keeps a
 * fixed list of Bluesky's hosts, which refuses any other PDS's gate page on iOS
 * (every navigation, the first included, is asked there), leaving the step
 * blank. Here the list is built from the service the sign-up is using.
 */

/** hCaptcha's script, assets and API, loaded by the gate page. */
const HCAPTCHA_HOSTS = [
  'js.hcaptcha.com',
  'newassets.hcaptcha.com',
  'api2.hcaptcha.com',
]

/**
 * Host of an https URL, or undefined for anything else. Uses `hostname` so a
 * URL with a port or credentials never matches a bare host.
 */
export function httpsHost(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const u = new URL(url)
    if (u.protocol !== 'https:' || u.port || u.username || u.password) {
      return undefined
    }
    return u.hostname.toLowerCase()
  } catch {
    return undefined
  }
}

/**
 * Exact hosts allowed in the captcha WebView: the sign-up service (the gate
 * page and its own POST and error redirects), the host the gate sends the
 * result to, and hCaptcha. `serviceUrl` is the PDS the user chose to sign up
 * on; the page itself is loaded from it, so trusting its host adds nothing.
 */
export function getCaptchaAllowedHosts({
  serviceUrl,
  redirectHost,
}: {
  serviceUrl: string | undefined
  redirectHost: string
}): string[] {
  const hosts = new Set(HCAPTCHA_HOSTS)
  hosts.add(redirectHost)
  const serviceHost = httpsHost(serviceUrl)
  if (serviceHost) hosts.add(serviceHost)
  return [...hosts]
}

/** Whether the WebView may load `url`: https, on one of `allowedHosts` exactly. */
export function isCaptchaUrlAllowed(
  url: string,
  allowedHosts: string[],
): boolean {
  const host = httpsHost(url)
  return !!host && allowedHosts.includes(host)
}
