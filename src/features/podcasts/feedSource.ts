import {PODCAST_PROXY_URL} from './config'

/*
 * Every feed is read through the feed proxy (`services/podcasts`), on every
 * platform. The proxy is where the rule is kept that the player shows only
 * podcasts Apple Podcasts lists, read from the address Apple gives for
 * them; a feed read any other way would get round it.
 */

/**
 * The show is a podcast, but not one Apple Podcasts lists, and the player
 * shows only those: a guard against feeds made up to be shown here.
 */
export class ShowNotListedError extends Error {
  constructor() {
    super('Show not listed')
    this.name = 'ShowNotListedError'
  }
}

async function ask(feedUrl: string): Promise<Response> {
  return fetch(`${PODCAST_PROXY_URL}?url=${encodeURIComponent(feedUrl)}`, {
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.8',
    },
  })
}

async function readError(
  res: Response,
): Promise<{error?: unknown; canonical?: unknown} | null> {
  return (await res.json().catch(() => null)) as {
    error?: unknown
    canonical?: unknown
  } | null
}

/**
 * A feed's text, and the address it was read from. That is the address
 * asked for, unless Apple lists the show at another one: the proxy then
 * names Apple's address and the feed is read from there instead, once. So a
 * feed that only copies a listed show's name leads to the real show.
 */
export async function fetchFeedText(
  feedUrl: string,
): Promise<{xml: string; feedUrl: string}> {
  if (!PODCAST_PROXY_URL) throw new Error('No podcast feed proxy configured')

  let address = feedUrl
  let res = await ask(address)
  if (res.status === 409) {
    const body = await readError(res)
    const canonical = body?.canonical
    if (
      body?.error !== 'Show moved' ||
      typeof canonical !== 'string' ||
      !/^https:\/\//i.test(canonical) ||
      canonical === address
    ) {
      throw new Error('Feed answered 409')
    }
    address = canonical
    res = await ask(address)
  }
  if (res.status === 403) {
    const body = await readError(res)
    if (body?.error === 'Show not listed') throw new ShowNotListedError()
    throw new Error('Feed answered 403')
  }
  if (!res.ok) throw new Error(`Feed answered ${res.status}`)
  return {xml: await res.text(), feedUrl: address}
}
