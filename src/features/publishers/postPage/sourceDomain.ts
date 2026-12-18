/** Short-link hosts owned by a publisher, which always lead to its own site. */
const PUBLISHER_SHORT_LINK_DOMAINS: Record<string, string> = {
  'n.pr': 'npr.org',
  'reut.rs': 'reuters.com',
  'f24.my': 'france24.com',
  'ft.trib.al': 'ft.com',
}

/** Shared shorteners that can lead anywhere, so they say nothing about the source. */
const GENERIC_SHORT_LINK_HOSTS = new Set([
  'bit.ly',
  'buff.ly',
  'dlvr.it',
  'ow.ly',
  'tinyurl.com',
  't.co',
])

/**
 * The site a reader lands on when opening an article link, for the byline.
 * Publisher-owned short links name the publisher's site; generic shorteners
 * name nothing rather than guess a destination.
 */
export function articleSourceDomain(url: string) {
  let host: string
  try {
    host = new URL(url).host.replace(/^www\./, '')
  } catch {
    return undefined
  }
  if (!host || GENERIC_SHORT_LINK_HOSTS.has(host)) return undefined
  return PUBLISHER_SHORT_LINK_DOMAINS[host] ?? host
}
