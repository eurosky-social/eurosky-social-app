import {type Client} from '@atproto/lex'

import {app} from '#/lexicons'
import {
  FIRST_PAGE_WAIT_MS,
  MAX_SOURCES_PER_PAGE,
  PublisherFeedAPI,
} from './feed'

function item(
  actor: string,
  index: number,
  extra: object = {},
): app.bsky.feed.defs.FeedViewPost {
  return {
    post: {
      $type: 'app.bsky.feed.defs#postView',
      uri: `at://${actor}/app.bsky.feed.post/${index}`,
      cid: 'bafytest',
      author: {did: actor, handle: `${actor}.test`},
      record: {
        $type: 'app.bsky.feed.post',
        text: `Story ${index}`,
        createdAt: new Date().toISOString(),
      },
      indexedAt: new Date().toISOString(),
    },
    ...extra,
  } as app.bsky.feed.defs.FeedViewPost
}

function clientFor(feeds: Record<string, app.bsky.feed.defs.FeedViewPost[]>) {
  const call = jest.fn(
    (
      _method: unknown,
      params: {actor: string},
      _options?: {signal?: AbortSignal},
    ) => Promise.resolve({feed: feeds[params.actor] ?? []}),
  )
  return {client: {call} as unknown as Client, call}
}

it('round-robins across publishers and continues the same turn on pagination', async () => {
  const {client, call} = clientFor(
    Object.fromEntries(
      ['a', 'b', 'c'].map(did => [
        did,
        [0, 1, 2, 3].map(index => item(did, index)),
      ]),
    ),
  )
  const api = new PublisherFeedAPI({client, dids: ['a', 'b', 'c']})
  const first = await api.fetch({cursor: undefined, limit: 4})
  const second = await api.fetch({cursor: first.cursor, limit: 4})
  expect(first.feed.map(item => item.post.author.did)).toEqual([
    'a',
    'b',
    'c',
    'a',
  ])
  expect(second.feed.map(item => item.post.author.did)).toEqual([
    'b',
    'c',
    'a',
    'b',
  ])
  expect(
    new Set([...first.feed, ...second.feed].map(item => item.post.uri)).size,
  ).toBe(8)
  expect(call).toHaveBeenCalledTimes(3)
  expect(call).toHaveBeenCalledWith(
    app.bsky.feed.getAuthorFeed,
    expect.objectContaining({
      filter: 'posts_no_replies',
      includePins: false,
      limit: 10,
    }),
    {signal: expect.any(AbortSignal)},
  )
})

it('excludes reposts, replies, foreign authors, duplicate posts and old stories', async () => {
  const reply = item('a', 2)
  reply.post.record.reply = {
    root: {uri: 'at://x/app.bsky.feed.post/one', cid: 'bafyr'},
    parent: {uri: 'at://x/app.bsky.feed.post/one', cid: 'bafyp'},
  }
  const old = item('a', 3)
  old.post.record.createdAt = new Date(Date.now() - 8 * 86400000).toISOString()
  const original = item('a', 0)
  const {client} = clientFor({
    a: [
      original,
      original,
      item('a', 1, {reason: {$type: 'app.bsky.feed.defs#reasonRepost'}}),
      reply,
      item('someone-else', 0),
      old,
    ],
  })
  const result = await new PublisherFeedAPI({client, dids: ['a']}).fetch({
    cursor: undefined,
    limit: 30,
  })
  expect(result.feed).toEqual([original])
  expect(result.cursor).toBeUndefined()
})

it('only requests videos for Shorts and excludes GIFs and ordinary posts', async () => {
  const video = item('a', 1)
  video.post.embed = {
    $type: 'app.bsky.embed.video#view',
    cid: 'bafyvideo',
    playlist: 'https://video.example/1.m3u8',
  }
  const gif = item('a', 2)
  gif.post.embed = {...video.post.embed, presentation: 'gif'}
  const {client, call} = clientFor({a: [video, gif, item('a', 3)]})
  const result = await new PublisherFeedAPI({
    client,
    dids: ['a'],
    videos: true,
  }).fetch({cursor: undefined, limit: 30})
  expect(result.feed).toEqual([video])
  expect(call).toHaveBeenCalledWith(
    app.bsky.feed.getAuthorFeed,
    expect.objectContaining({filter: 'posts_with_video'}),
    {signal: expect.any(AbortSignal)},
  )
})

it('keeps successful sources, retries a failing source on the next page, and surfaces total failure', async () => {
  const {client, call} = clientFor({a: [item('a', 0)]})
  call.mockImplementation((_method: unknown, {actor}: {actor: string}) =>
    actor === 'b'
      ? Promise.reject(new Error('offline'))
      : Promise.resolve({feed: [item('a', 0)]}),
  )
  const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
  const first = await api.fetch({cursor: undefined, limit: 30})
  expect(first.feed).toHaveLength(1)
  expect(first.cursor).toBeDefined()
  call.mockImplementation((_method: unknown, {actor}: {actor: string}) =>
    Promise.resolve({feed: actor === 'b' ? [item('b', 0)] : []}),
  )
  const second = await api.fetch({cursor: first.cursor, limit: 30})
  expect(second.feed.map(item => item.post.author.did)).toEqual(['b'])
  call.mockRejectedValue(new Error('offline'))
  await expect(
    new PublisherFeedAPI({client, dids: ['a', 'b']}).fetch({
      cursor: undefined,
      limit: 30,
    }),
  ).rejects.toThrow('offline')
})

it('resets queues on refresh', async () => {
  const {client} = clientFor({a: [item('a', 0), item('a', 1)]})
  const api = new PublisherFeedAPI({client, dids: ['a']})
  const first = await api.fetch({cursor: undefined, limit: 1})
  const refreshed = await api.fetch({cursor: undefined, limit: 1})
  expect(refreshed.feed).toEqual(first.feed)
})

/** A client whose answers the test releases one source at a time. */
function deferredClient() {
  const pending = new Map<
    string,
    {
      resolve: (
        feed: app.bsky.feed.defs.FeedViewPost[],
        cursor?: string,
      ) => void
      reject: (error: Error) => void
      signal?: AbortSignal
      limit: number
    }
  >()
  const call = jest.fn(
    (
      _method: unknown,
      params: {actor: string; limit: number},
      options?: {signal?: AbortSignal},
    ) =>
      new Promise<{feed: app.bsky.feed.defs.FeedViewPost[]; cursor?: string}>(
        (resolve, reject) => {
          pending.set(params.actor, {
            resolve: (feed, cursor) => resolve({feed, cursor}),
            reject,
            signal: options?.signal,
            limit: params.limit,
          })
          options?.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          )
        },
      ),
  )
  return {client: {call} as unknown as Client, call, pending}
}
const posts = (did: string, count = 5) =>
  Array.from({length: count}, (_, index) => item(did, index))
const authors = (feed: app.bsky.feed.defs.FeedViewPost[]) =>
  feed.map(post => post.post.author.did)

it('forwards cancellation to every request and leaves the sources retryable', async () => {
  const {client, call, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
  const controller = new AbortController()
  const first = api.fetch({
    cursor: undefined,
    limit: 4,
    signal: controller.signal,
  })
  controller.abort(new Error('cancelled'))
  await expect(first).rejects.toThrow('cancelled')
  expect(pending.get('a')?.signal?.aborted).toBe(true)
  expect(pending.get('b')?.signal?.aborted).toBe(true)
  const retry = api.fetch({cursor: '1', limit: 4})
  expect(call).toHaveBeenCalledTimes(4)
  pending.get('a')?.resolve(posts('a', 1))
  pending.get('b')?.resolve(posts('b', 1))
  expect(authors((await retry).feed)).toEqual(['a', 'b'])
})

it('returns the first page once most sources fill it, and lets the rest join the rotation', async () => {
  const {client, call, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b', 'c']})
  const first = api.fetch({cursor: undefined, limit: 4})
  expect(call).toHaveBeenCalledTimes(3)
  expect(pending.get('a')?.limit).toBe(10)
  /* One source could fill the page, but it is not two thirds of them. */
  pending.get('b')?.resolve(posts('b'))
  let done = false
  void first.then(() => (done = true))
  await new Promise(resolve => setImmediate(resolve))
  expect(done).toBe(false)
  pending.get('a')?.resolve(posts('a'))
  const page = await first
  expect(authors(page.feed)).toEqual(['a', 'b', 'a', 'b'])
  expect(page.cursor).toBeDefined()

  /* The next page waits for the late sources instead of asking again. */
  const second = api.fetch({cursor: page.cursor, limit: 8})
  pending.get('c')?.resolve(posts('c'))
  const next = await second
  expect(call).toHaveBeenCalledTimes(3)
  expect(authors(next.feed)).toEqual(['c', 'a', 'b', 'c', 'a', 'b', 'c', 'a'])
  expect(
    new Set([...page.feed, ...next.feed].map(post => post.post.uri)).size,
  ).toBe(12)
})

it('does not hold a later page for a top-up the queues can do without', async () => {
  const {client, call, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
  const first = api.fetch({cursor: undefined, limit: 4})
  pending.get('a')?.resolve(posts('a', 3), 'more')
  pending.get('b')?.resolve(posts('b', 9))
  expect(authors((await first).feed)).toEqual(['a', 'b', 'a', 'b'])
  /* `a` is nearly dry and is topped up, but `b` alone fills this page. */
  const second = await api.fetch({cursor: '1', limit: 4})
  expect(authors(second.feed)).toEqual(['a', 'b', 'b', 'b'])
  expect(call).toHaveBeenCalledTimes(3)
  expect(pending.get('a')?.limit).toBe(30)
  pending.get('a')?.resolve(posts('a', 6).slice(3))
  const third = await api.fetch({cursor: second.cursor, limit: 4})
  expect(authors(third.feed)).toEqual(['a', 'b', 'a', 'b'])
})

it('leaves requests an earlier page started alone when a later page is cancelled', async () => {
  const {client, call, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b', 'c']})
  const first = api.fetch({cursor: undefined, limit: 2})
  pending.get('a')?.resolve(posts('a', 2))
  pending.get('b')?.resolve(posts('b', 2))
  const page = await first
  const controller = new AbortController()
  const second = api.fetch({
    cursor: page.cursor,
    limit: 4,
    signal: controller.signal,
  })
  controller.abort(new Error('cancelled'))
  await expect(second).rejects.toThrow('cancelled')
  expect(pending.get('c')?.signal?.aborted).toBe(false)
  const again = api.fetch({cursor: page.cursor, limit: 4})
  pending.get('c')?.resolve(posts('c', 2))
  expect(authors((await again).feed)).toEqual(['c', 'a', 'b', 'c'])
  expect(call).toHaveBeenCalledTimes(3)
})

it('retries a source that fails after the first page went out', async () => {
  const {client, call, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
  const first = api.fetch({cursor: undefined, limit: 2})
  pending.get('a')?.resolve(posts('a', 4))
  const page = await first
  expect(authors(page.feed)).toEqual(['a', 'a'])
  const second = api.fetch({cursor: page.cursor, limit: 2})
  pending.get('b')?.reject(new Error('offline'))
  expect(authors((await second).feed)).toEqual(['a', 'a'])
  /* Let the failure settle, so the next page sees a source to ask again. */
  await new Promise(resolve => setImmediate(resolve))
  const third = api.fetch({cursor: '2', limit: 2})
  expect(call).toHaveBeenCalledTimes(3)
  pending.get('b')?.resolve(posts('b', 1))
  expect(authors((await third).feed)).toEqual(['b'])
})

it('stops waiting for slow sources and shows what has arrived', async () => {
  jest.useFakeTimers()
  try {
    const {client, pending} = deferredClient()
    const api = new PublisherFeedAPI({client, dids: ['a', 'b', 'c']})
    const first = api.fetch({cursor: undefined, limit: 30})
    pending.get('b')?.resolve(posts('b', 2))
    await jest.advanceTimersByTimeAsync(FIRST_PAGE_WAIT_MS)
    const page = await first
    expect(authors(page.feed)).toEqual(['b', 'b'])
    expect(page.cursor).toBeDefined()
  } finally {
    jest.useRealTimers()
  }
})

it('drops answers to requests a refresh has replaced', async () => {
  const {client, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
  const first = api.fetch({cursor: undefined, limit: 2})
  pending.get('a')?.resolve(posts('a', 4))
  await first
  const stale = pending.get('b')
  const refresh = api.fetch({cursor: undefined, limit: 4})
  expect(stale?.signal?.aborted).toBe(true)
  stale?.resolve(posts('b', 4))
  pending.get('a')?.resolve(posts('a', 2))
  pending.get('b')?.resolve(posts('b', 2))
  expect(authors((await refresh).feed)).toEqual(['a', 'b', 'a', 'b'])
})

it('asks nothing for a page that is already cancelled', async () => {
  const {client, call} = clientFor({a: posts('a', 2)})
  const controller = new AbortController()
  controller.abort(new Error('cancelled'))
  await expect(
    new PublisherFeedAPI({client, dids: ['a']}).fetch({
      cursor: undefined,
      limit: 2,
      signal: controller.signal,
    }),
  ).rejects.toThrow('cancelled')
  expect(call).not.toHaveBeenCalled()
})

it('fails a page that a refresh overtook instead of draining the new queues', async () => {
  const {client, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a']})
  const overtaken = api.fetch({cursor: undefined, limit: 2})
  const refresh = api.fetch({cursor: undefined, limit: 2})
  await expect(overtaken).rejects.toThrow('Aborted')
  pending.get('a')?.resolve(posts('a', 2))
  expect(authors((await refresh).feed)).toEqual(['a', 'a'])
})

it('reaches the error UI when every source fails after the wait is over', async () => {
  jest.useFakeTimers()
  try {
    const {client, pending} = deferredClient()
    const api = new PublisherFeedAPI({client, dids: ['a', 'b']})
    const first = api.fetch({cursor: undefined, limit: 30})
    const failed = expect(first).rejects.toThrow('offline')
    await jest.advanceTimersByTimeAsync(FIRST_PAGE_WAIT_MS + 1000)
    pending.get('a')?.reject(new Error('offline'))
    pending.get('b')?.reject(new Error('offline'))
    await failed
  } finally {
    jest.useRealTimers()
  }
})

it('peeks at the latest post and aborts what the probe did not wait for', async () => {
  const {client, pending} = deferredClient()
  const api = new PublisherFeedAPI({client, dids: ['a', 'b', 'c']})
  const peek = api.peekLatest()
  pending.get('a')?.resolve(posts('a', 2))
  pending.get('b')?.resolve(posts('b', 2))
  const slow = pending.get('c')
  expect((await peek)?.post.author.did).toBe('a')
  expect(slow?.signal?.aborted).toBe(true)
})

it('caps the sources asked per page and brings the rest in on the next', async () => {
  const dids = Array.from(
    {length: MAX_SOURCES_PER_PAGE + 5},
    (_, index) => `s${index}`,
  )
  const {client, call} = clientFor(
    Object.fromEntries(dids.map(did => [did, posts(did, 3)])),
  )
  const api = new PublisherFeedAPI({client, dids})
  const first = await api.fetch({cursor: undefined, limit: 30})
  expect(call).toHaveBeenCalledTimes(MAX_SOURCES_PER_PAGE)
  expect(new Set(authors(first.feed)).size).toBe(MAX_SOURCES_PER_PAGE)
  const second = await api.fetch({cursor: first.cursor, limit: 30})
  const asked = call.mock.calls
    .slice(MAX_SOURCES_PER_PAGE)
    .map(([, params]) => params.actor)
  expect(asked.slice(0, 5)).toEqual(dids.slice(MAX_SOURCES_PER_PAGE))
  expect(asked.length).toBeLessThanOrEqual(MAX_SOURCES_PER_PAGE)
  expect(new Set(authors(second.feed))).toEqual(new Set(dids))
})

it('asks a lone source for a whole page', async () => {
  const {client, call} = clientFor({a: posts('a', 3)})
  await new PublisherFeedAPI({client, dids: ['a']}).fetch({
    cursor: undefined,
    limit: 30,
  })
  expect(call).toHaveBeenCalledWith(
    app.bsky.feed.getAuthorFeed,
    expect.objectContaining({limit: 30}),
    expect.anything(),
  )
})
