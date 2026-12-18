import {type DutchEventPost} from '#/features/news/dutch/types'
import {
  chunk,
  hasVideo,
  inRequestedOrder,
  linkedPostUris,
  publisherDids,
  tierPosts,
  toVideoCardData,
} from '../conversation'

function post(uri: string, how: DutchEventPost['how']): DutchEventPost {
  return {uri, did: 'did:plc:a', handle: null, text: '', createdAt: '', how}
}

describe('linkedPostUris', () => {
  it('keeps link matches only, newest event first, each once', () => {
    const uris = linkedPostUris([
      {day: '2026-12-07', posts: [post('at://old', 'link')]},
      {
        day: '2026-12-09',
        posts: [
          post('at://new-1', 'link'),
          post('at://kw', 'keywords'),
          post('at://new-2', 'link'),
          post('at://none', null),
        ],
      },
      {day: '2026-12-08', posts: [post('at://new-1', 'link')]},
    ])
    expect(uris).toEqual(['at://new-1', 'at://new-2', 'at://old'])
  })

  it('handles events without posts', () => {
    expect(linkedPostUris([{day: '2026-12-09'}])).toEqual([])
  })
})

describe('inRequestedOrder', () => {
  it('orders by the request and drops posts that did not come back', () => {
    const posts = [{uri: 'b'}, {uri: 'a'}]
    expect(inRequestedOrder(['a', 'gone', 'b'], posts)).toEqual([
      {uri: 'a'},
      {uri: 'b'},
    ])
  })
})

describe('hasVideo', () => {
  it('finds a video on its own and beside a quoted post', () => {
    const video = {$type: 'app.bsky.embed.video#view', cid: 'c', playlist: 'p'}
    expect(hasVideo({embed: video} as never)).toBe(true)
    expect(
      hasVideo({
        embed: {
          $type: 'app.bsky.embed.recordWithMedia#view',
          record: {
            $type: 'app.bsky.embed.record#view',
            record: {
              $type: 'app.bsky.embed.record#viewNotFound',
              uri: 'x',
              notFound: true,
            },
          },
          media: video,
        },
      } as never),
    ).toBe(true)
    expect(hasVideo({embed: undefined})).toBe(false)
  })
})

describe('chunk', () => {
  it('splits into groups of a size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })
})

describe('tierPosts', () => {
  const by = (did: string, following = false) => ({
    uri: `at://${did}/post`,
    author: {did, viewer: following ? {following: 'at://follow'} : {}},
  })

  it('puts followed people first, then everyone, without publishers', () => {
    const tiers = tierPosts(
      [by('did:a'), by('did:pub'), by('did:friend', true), by('did:b')],
      new Set(['did:pub']),
    )
    expect(tiers.network.map(p => p.author.did)).toEqual(['did:friend'])
    expect(tiers.atmosphere.map(p => p.author.did)).toEqual(['did:a', 'did:b'])
  })

  it('leaves out a publisher even when the reader follows it', () => {
    const tiers = tierPosts([by('did:pub', true)], new Set(['did:pub']))
    expect(tiers.network).toHaveLength(0)
    expect(tiers.atmosphere).toHaveLength(0)
  })
})

describe('publisherDids', () => {
  it('collects the outlets’ accounts', () => {
    expect(
      publisherDids([
        {outlet: {did: 'did:x'}},
        {outlet: {did: null}},
        {outlet: null},
        {outlet: {did: 'did:x'}},
      ]),
    ).toEqual(new Set(['did:x']))
  })
})

describe('toVideoCardData', () => {
  const author = {did: 'did:plc:a', handle: 'ann.test', avatar: 'av'}
  function videoPost(
    aspectRatio: {width: number; height: number} | undefined,
    text = 'Flood footage',
  ) {
    return {
      uri: 'at://did:plc:a/app.bsky.feed.post/3abc',
      author,
      record: {text},
      indexedAt: '2026-12-10T09:00:00Z',
      embed: {
        $type: 'app.bsky.embed.video#view',
        cid: 'c',
        playlist: 'p',
        thumbnail: 'thumb',
        aspectRatio,
      },
    } as never
  }

  it('turns a video post into a card that leads to the post', () => {
    expect(toVideoCardData(videoPost({width: 16, height: 9}))).toEqual({
      key: 'at://did:plc:a/app.bsky.feed.post/3abc',
      href: '/profile/ann.test/post/3abc',
      kind: 'video',
      title: 'Flood footage',
      thumbnail: 'thumb',
      channel: {name: 'ann.test', avatar: 'av'},
      at: '2026-12-10T09:00:00Z',
    })
  })

  it('makes taller-than-wide videos shorts', () => {
    expect(toVideoCardData(videoPost({width: 9, height: 16}))?.kind).toBe(
      'short',
    )
  })

  it('titles an empty post by its author and cuts long text', () => {
    expect(toVideoCardData(videoPost(undefined, ''))?.title).toBe('ann.test')
    const title = toVideoCardData(videoPost(undefined, 'x'.repeat(300)))?.title
    expect(title?.length).toBe(140)
    expect(title?.endsWith('…')).toBe(true)
  })

  it('gives nothing for a post without a video', () => {
    expect(
      toVideoCardData({
        ...(videoPost(undefined) as object),
        embed: undefined,
      } as never),
    ).toBeNull()
  })
})
