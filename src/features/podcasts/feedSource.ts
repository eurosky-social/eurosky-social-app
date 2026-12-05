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

/*
 * The proxy refuses an address that sends more than 20 requests a second
 * (see "Limits" in services/podcasts/README.md), and the Podcasts screen
 * asks for every followed show at once. So feeds are asked for at a pace:
 * the first BURST go straight out, which covers most libraries, and the rest
 * follow at PER_SECOND, half of what the proxy allows.
 */
const BURST = 20
const PER_SECOND = 10
let allowance = BURST
let counted = Date.now()
let lastTurn: Promise<void> = Promise.resolve()

/** Resolves when the next request to the proxy may go out. */
function takeTurn(): Promise<void> {
  lastTurn = lastTurn.then(async () => {
    const now = Date.now()
    allowance = Math.min(
      BURST,
      allowance + ((now - counted) / 1000) * PER_SECOND,
    )
    counted = now
    if (allowance >= 1) {
      allowance -= 1
      return
    }
    const wait = ((1 - allowance) / PER_SECOND) * 1000
    await new Promise<void>(resolve => setTimeout(resolve, wait))
    allowance = 0
    counted = Date.now()
  })
  return lastTurn
}

async function ask(feedUrl: string): Promise<Response> {
  await takeTurn()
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
