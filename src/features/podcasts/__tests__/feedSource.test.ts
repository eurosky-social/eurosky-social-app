import {afterEach, describe, expect, it, jest} from '@jest/globals'

jest.mock('../config', () => ({
  PODCAST_PROXY_URL: 'https://proxy.example.eu',
}))

/* eslint-disable @typescript-eslint/no-require-imports */
const {fetchFeedText, ShowNotListedError} =
  require('../feedSource') as typeof import('../feedSource')
/* eslint-enable @typescript-eslint/no-require-imports */

const realFetch = globalThis.fetch
const asked: string[] = []

/** Stands in for the proxy: one answer per feed address. */
function proxy(answers: Record<string, {status: number; body: unknown}>) {
  asked.length = 0
  globalThis.fetch = jest.fn((input: unknown) => {
    const feed = new URL(String(input)).searchParams.get('url') ?? ''
    asked.push(feed)
    const answer = answers[feed] ?? {status: 502, body: {error: 'x'}}
    return Promise.resolve(
      new Response(
        typeof answer.body === 'string'
          ? answer.body
          : JSON.stringify(answer.body),
        {status: answer.status},
      ),
    )
  })
}

afterEach(() => {
  globalThis.fetch = realFetch
})

describe('fetchFeedText', () => {
  it('reads a listed feed through the proxy', async () => {
    proxy({'https://a.example.eu/feed': {status: 200, body: '<rss/>'}})
    await expect(fetchFeedText('https://a.example.eu/feed')).resolves.toEqual({
      xml: '<rss/>',
      feedUrl: 'https://a.example.eu/feed',
    })
  })

  it('goes to the address Apple lists the show at, once', async () => {
    proxy({
      'https://copy.example.eu/feed': {
        status: 409,
        body: {error: 'Show moved', canonical: 'https://real.example.eu/feed'},
      },
      'https://real.example.eu/feed': {status: 200, body: '<rss>real</rss>'},
    })
    await expect(
      fetchFeedText('https://copy.example.eu/feed'),
    ).resolves.toEqual({
      xml: '<rss>real</rss>',
      feedUrl: 'https://real.example.eu/feed',
    })
    expect(asked).toEqual([
      'https://copy.example.eu/feed',
      'https://real.example.eu/feed',
    ])
  })

  it('does not follow a second move, or one to itself or off https', async () => {
    proxy({
      'https://a.example.eu/feed': {
        status: 409,
        body: {error: 'Show moved', canonical: 'https://b.example.eu/feed'},
      },
      'https://b.example.eu/feed': {
        status: 409,
        body: {error: 'Show moved', canonical: 'https://c.example.eu/feed'},
      },
      'https://self.example.eu/feed': {
        status: 409,
        body: {error: 'Show moved', canonical: 'https://self.example.eu/feed'},
      },
      'https://plain.example.eu/feed': {
        status: 409,
        body: {error: 'Show moved', canonical: 'http://x.example.eu/feed'},
      },
    })
    await expect(fetchFeedText('https://a.example.eu/feed')).rejects.toThrow(
      'Feed answered 409',
    )
    expect(asked).toHaveLength(2)
    await expect(
      fetchFeedText('https://self.example.eu/feed'),
    ).rejects.toThrow()
    await expect(
      fetchFeedText('https://plain.example.eu/feed'),
    ).rejects.toThrow()
  })

  it('says so when the show is not listed', async () => {
    proxy({
      'https://junk.example.eu/feed': {
        status: 403,
        body: {error: 'Show not listed'},
      },
      'https://local.example.eu/feed': {
        status: 403,
        body: {error: 'Host not allowed'},
      },
      'https://unsure.example.eu/feed': {
        status: 503,
        body: {error: 'Listing could not be checked'},
      },
    })
    await expect(
      fetchFeedText('https://junk.example.eu/feed'),
    ).rejects.toBeInstanceOf(ShowNotListedError)
    await expect(
      fetchFeedText('https://local.example.eu/feed'),
    ).rejects.not.toBeInstanceOf(ShowNotListedError)
    await expect(
      fetchFeedText('https://unsure.example.eu/feed'),
    ).rejects.toThrow('Feed answered 503')
  })
})

describe('pacing', () => {
  it('sends a first burst at once and the rest at a steady pace', async () => {
    const feeds = Array.from(
      {length: 45},
      (_, i) => `https://many.example.eu/feed-${i}`,
    )
    proxy(
      Object.fromEntries(
        feeds.map(feed => [feed, {status: 200, body: '<rss/>'}]),
      ),
    )
    const started = Date.now()
    const all = Promise.all(feeds.map(feed => fetchFeedText(feed)))
    await new Promise(resolve => setTimeout(resolve, 100))
    // The burst is 20, less whatever the tests above have used.
    expect(asked.length).toBeGreaterThanOrEqual(10)
    expect(asked.length).toBeLessThanOrEqual(22)
    await all
    expect(asked).toEqual(feeds)
    // At least 23 waited their turn at 10 a second.
    expect(Date.now() - started).toBeGreaterThanOrEqual(2000)
  }, 15000)
})
