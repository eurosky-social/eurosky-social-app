import {type Client} from '@atproto/lex'
import {type AtIdentifierString} from '@atproto/syntax'

import {type FeedAPI, type FeedAPIResponse} from '#/lib/api/feed/types'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {parseEmbed} from '#/types/bsky/post'
import {discoverPublisherDids} from './discover'

/**
 * Sources asked in one page at most. Discover's featured set fits in one; a
 * reader who follows more gets the rest on the following pages.
 */
export const MAX_SOURCES_PER_PAGE = 20
/** Posts asked of each source once it is in the rotation. */
const TOP_UP_LIMIT = 30
/**
 * Posts asked of each source on the first page, where many sources share it:
 * a third of the payload, and still several pages' worth between them.
 */
const FIRST_LIMIT = 10
/**
 * A full first page goes out once this share of its sources has answered:
 * enough of them for Top stories to be chosen from, without the slowest.
 */
const FIRST_PAGE_QUORUM = 2 / 3
/** After this long the first page goes out with whatever has arrived. */
export const FIRST_PAGE_WAIT_MS = 2000

type Source = {
  did: string
  cursor?: string
  queue: app.bsky.feed.defs.FeedViewPost[]
  hasMore: boolean
  /** Has answered once; until then it is new to the rotation and asked first. */
  fetched: boolean
  /** The request in flight. Settles to its error, never rejects. */
  loading?: Promise<unknown>
  abort?: AbortController
}

/** Direct appview author feeds, independent of RSS, outlet APIs and editorial layouts. */
export class PublisherFeedAPI implements FeedAPI {
  private sources: Source[] = []
  private seen = new Set<string>()
  private turn = 0
  private page = 0

  constructor(
    private options: {
      client: Client
      videos?: boolean
      /** Defaults to Discover's sources. */
      dids?: readonly string[]
    },
  ) {}

  private reset() {
    /* A refresh starts over: nothing still in flight may reach the new queues. */
    this.abort()
    this.sources = (this.options.dids ?? discoverPublisherDids()).map(did => ({
      did,
      queue: [],
      hasMore: true,
      fetched: false,
    }))
    this.seen = new Set()
    this.turn = 0
    this.page = 0
  }

  private abort(sources = this.sources, reason?: unknown) {
    for (const source of sources) source.abort?.abort(reason)
  }

  async peekLatest() {
    const probe = new PublisherFeedAPI(this.options)
    try {
      return (await probe.fetch({cursor: undefined, limit: 1})).feed[0]
    } finally {
      /* The probe returns on its quorum; nobody will read the rest. */
      probe.abort()
    }
  }

  async fetch({
    cursor,
    limit,
    signal,
  }: {
    cursor: string | undefined
    limit: number
    signal?: AbortSignal
  }): Promise<FeedAPIResponse> {
    /* Before anything is asked, or it would be asked only to be aborted. */
    if (signal?.aborted) throw abortReason(signal)
    const first = !cursor
    if (first) this.reset()
    const sources = this.sources
    /*
     * Requests the first page did not wait for are part of this page, and
     * count against its cap. New sources go before top-ups, so everything the
     * reader follows is in the rotation as early as the cap allows.
     */
    const late = this.sources.filter(source => !!source.loading)
    const wanted = this.sources.filter(
      source => source.hasMore && !source.loading && source.queue.length < 2,
    )
    const starting = [
      ...wanted.filter(source => !source.fetched),
      ...wanted.filter(source => source.fetched),
    ].slice(0, Math.max(0, MAX_SOURCES_PER_PAGE - late.length))
    /* A page shared by few sources needs more from each of them. */
    const each = first
      ? Math.min(
          TOP_UP_LIMIT,
          Math.max(FIRST_LIMIT, Math.ceil((limit * 2) / starting.length)),
        )
      : TOP_UP_LIMIT
    const requests = [
      ...late.map(source => source.loading!),
      ...starting.map(source => this.load(source, each)),
    ]
    const errors = await this.answers(requests, starting, signal, limit, first)
    /* A refresh replaced the queues while this page waited: they are not its. */
    if (this.sources !== sources) throw new Error('Aborted')

    const feed: app.bsky.feed.defs.FeedViewPost[] = []
    let emptyTurns = 0
    while (
      feed.length < limit &&
      this.sources.length &&
      emptyTurns < this.sources.length
    ) {
      const source = this.sources[this.turn]
      this.turn = (this.turn + 1) % this.sources.length
      const item = source.queue.shift()
      if (item) {
        feed.push(item)
        emptyTurns = 0
      } else {
        emptyTurns++
      }
    }
    if (!feed.length && errors.length) throw errors[0]
    const hasMore = this.sources.some(
      source => source.hasMore || source.queue.length || !!source.loading,
    )
    return {feed, cursor: hasMore ? String(++this.page) : undefined}
  }

  /**
   * Waits for the requests and resolves to the errors so far, but no longer
   * than it takes to fill the page: the rest keep loading into their queues
   * and join the rotation on a following page. The first page also wants a
   * quorum of its sources, and gives up on that after a while; a later page
   * the queues can already fill does not wait at all.
   *
   * Cancelling aborts the requests this page `started`. Those it inherited
   * are left to finish: the query cancels a page whenever another is asked
   * for, and they would only have to be asked again.
   */
  private answers(
    requests: Promise<unknown>[],
    started: Source[],
    signal: AbortSignal | undefined,
    fill: number,
    first: boolean,
  ) {
    const errors: unknown[] = []
    let settled = 0
    let overdue = false
    return new Promise<unknown[]>((resolve, reject) => {
      let done = false
      let timer: ReturnType<typeof setTimeout> | undefined
      /* Cleans up in the same step, so nothing fires for a page already out. */
      const finish = (error?: Error) => {
        if (done) return
        done = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
        if (error) reject(error)
        else resolve(errors)
      }
      const check = () => {
        if (done) return
        if (settled === requests.length) return finish()
        const queued = this.sources.reduce(
          (sum, source) => sum + source.queue.length,
          0,
        )
        if (
          overdue
            ? queued > 0
            : queued >= fill &&
              (!first ||
                settled >= Math.ceil(requests.length * FIRST_PAGE_QUORUM))
        )
          finish()
      }
      const onAbort = () => {
        const reason = abortReason(signal)
        this.abort(started, reason)
        finish(reason)
      }
      signal?.addEventListener('abort', onAbort)
      if (first)
        timer = setTimeout(() => {
          overdue = true
          check()
        }, FIRST_PAGE_WAIT_MS)
      for (const request of requests)
        void request.then(error => {
          settled++
          if (error !== undefined) errors.push(error)
          check()
        })
      check()
    })
  }

  private load(source: Source, limit: number) {
    const controller = new AbortController()
    const loading = this.request(source, limit, controller.signal)
      .then(
        () => undefined,
        (error: unknown) => error ?? new Error('Publisher feed failed'),
      )
      .finally(() => {
        if (source.loading !== loading) return
        source.loading = undefined
        source.abort = undefined
      })
    source.loading = loading
    source.abort = controller
    return loading
  }

  private async request(source: Source, limit: number, signal: AbortSignal) {
    const data = await this.options.client.call(
      app.bsky.feed.getAuthorFeed,
      {
        actor: source.did as AtIdentifierString,
        filter: this.options.videos ? 'posts_with_video' : 'posts_no_replies',
        includePins: false,
        cursor: source.cursor,
        limit,
      },
      {signal},
    )
    /* Aborted between the answer and here: its queues are no longer ours. */
    if (signal.aborted) throw new Error('Aborted')
    source.fetched = true
    source.cursor = data.cursor
    source.hasMore = !!data.cursor && data.feed.length > 0
    for (const item of data.feed) {
      if (
        !isPublisherOriginal(item, source.did) ||
        !bsky.isType(app.bsky.feed.post.main, item.post.record)
      )
        continue
      if (
        Date.parse(item.post.record.createdAt) <
        Date.now() - 7 * 24 * 60 * 60 * 1000
      ) {
        source.hasMore = false
        continue
      }
      if (this.options.videos) {
        const embed = parseEmbed(item.post.embed)
        const media = embed.type === 'post_with_media' ? embed.media : embed
        if (media.type !== 'video' || media.view.presentation === 'gif')
          continue
      }
      if (this.seen.has(item.post.uri)) continue
      this.seen.add(item.post.uri)
      source.queue.push(item)
    }
  }
}

function abortReason(signal?: AbortSignal) {
  return signal?.reason instanceof Error ? signal.reason : new Error('Aborted')
}

export function isPublisherOriginal(
  item: app.bsky.feed.defs.FeedViewPost,
  did: string,
) {
  return (
    item.post.author.did === did &&
    !item.reason &&
    bsky.isType(app.bsky.feed.post.main, item.post.record) &&
    !item.post.record.reply
  )
}
