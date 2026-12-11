jest.unmock('multiformats/cid')
jest.unmock('multiformats/hashes/hasher')

import {type Client} from '@atproto/lex'
import {toDatetimeString} from '@atproto/syntax'
import {RichText} from '@bsky/sdk/richtext'
import {i18n} from '@lingui/core'
import {QueryClient} from '@tanstack/react-query'

import {fetchResolveLinkQuery} from '#/state/queries/resolve-link'
import {type PostDraft} from '#/view/com/composer/state/composer'
import {
  forgetPostedComment,
  postedCommentsOn,
} from '#/features/mediaTime/postedComments'
import {fetchIsTrustedTile} from '#/features/tiles/author'
import {UntrustedTileAuthorError} from '#/features/tiles/permissions'
import {fetchTilesPaused, TilesPausedError} from '#/features/tiles/policy'
import {com} from '#/lexicons'
import {post} from '../index'

jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))
/*
 * EUROSKY: the checks a tile post goes through before it is written. The real
 * modules pull the session state in, so the two checks are stood in for; the
 * tests of a tile post at the end of this file say what each one answers.
 */
jest.mock('#/features/tiles/author', () => ({fetchIsTrustedTile: jest.fn()}))
jest.mock('#/features/tiles/permissions', () => ({
  UntrustedTileAuthorError: class UntrustedTileAuthorError extends Error {},
}))
jest.mock('#/features/tiles/policy', () => ({
  fetchTilesPaused: jest.fn(),
  TilesPausedError: class TilesPausedError extends Error {},
}))
jest.mock('#/state/gallery', () => ({compressImage: jest.fn()}))
jest.mock('#/state/queries/resolve-link', () => ({
  fetchResolveGifQuery: jest.fn(),
  fetchResolveLinkQuery: jest.fn(),
}))
jest.mock('#/state/queries/threadgate', () => ({
  createThreadgateRecord: jest.fn(),
  threadgateAllowUISettingToAllowRecordValue: jest.fn(),
}))

it('publishes ordinary posts in one validated batch, ignoring obsolete seasonal metadata', async () => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  const call = jest
    .fn<Promise<unknown>, [unknown, com.atproto.repo.applyWrites.$InputBody]>()
    .mockResolvedValue({})
  const client = {assertDid: 'did:plc:alice', call} as unknown as Client
  const createDraft = (id: string): PostDraft => ({
    id,
    richtext: new RichText({text: `Post ${id}`}),
    labels: [],
    embed: {media: undefined, quote: undefined, link: undefined},
    shortenedGraphemeLength: 6,
  })
  const legacyDraft = {...createDraft('1'), halloweenCostumeNumber: 3}
  const {uris} = await post(new QueryClient(), {
    thread: {
      posts: [legacyDraft, createDraft('2')],
      threadgate: [{type: 'everybody'}],
      postgate: {
        $type: 'app.bsky.feed.postgate',
        createdAt: toDatetimeString(new Date()),
        post: 'at://did:plc:alice/app.bsky.feed.post/placeholder',
      },
    },
    appviewClient: client,
    pdsClient: client,
    chatClient: client,
  })

  expect(uris).toHaveLength(2)
  expect(call).toHaveBeenCalledTimes(1)
  expect(call).toHaveBeenCalledWith(com.atproto.repo.applyWrites, {
    repo: 'did:plc:alice',
    validate: true,
    writes: uris.map((uri, index) =>
      expect.objectContaining({
        $type: 'com.atproto.repo.applyWrites#create',
        collection: 'app.bsky.feed.post',
        rkey: uri.split('/').at(-1),
        value: expect.objectContaining({
          $type: 'app.bsky.feed.post',
          text: `Post ${index + 1}`,
        }),
      }),
    ),
  })
  for (const write of call.mock.calls[0][1].writes) {
    expect(write).not.toHaveProperty('value.isHalloweenCostume')
  }
})

it('links only the first post to a second of the replied-to video', async () => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  const call = jest
    .fn<Promise<unknown>, [unknown, com.atproto.repo.applyWrites.$InputBody]>()
    .mockImplementation((method: unknown) => {
      if (method === com.atproto.repo.applyWrites) return Promise.resolve({})
      // resolveReply: the replied-to post
      return Promise.resolve({
        posts: [
          {
            uri: 'at://did:plc:bob/app.bsky.feed.post/3lvideo',
            cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
            record: {},
          },
        ],
      })
    })
  const client = {assertDid: 'did:plc:alice', call} as unknown as Client
  const createDraft = (id: string, text: string): PostDraft => ({
    id,
    richtext: new RichText({text}),
    labels: [],
    embed: {media: undefined, quote: undefined, link: undefined},
    shortenedGraphemeLength: text.length,
  })

  const {uris} = await post(new QueryClient(), {
    thread: {
      posts: [createDraft('1', 'This part!'), createDraft('2', 'And more')],
      threadgate: [{type: 'everybody'}],
      postgate: {
        $type: 'app.bsky.feed.postgate',
        createdAt: toDatetimeString(new Date()),
        post: 'at://did:plc:alice/app.bsky.feed.post/placeholder',
      },
    },
    replyTo: 'at://did:plc:bob/app.bsky.feed.post/3lvideo',
    mediaTime: {
      videoPostUri: 'at://did:plc:bob/app.bsky.feed.post/3lvideo',
      seconds: 41,
    },
    appviewClient: client,
    pdsClient: client,
    chatClient: client,
  })

  const writes = call.mock.calls.find(
    ([method]) => method === com.atproto.repo.applyWrites,
  )![1].writes as {value: Record<string, unknown>}[]
  const [first, second] = writes.map(w => w.value)

  expect(first['network.eurosky.mediaTime']).toEqual({
    $type: 'network.eurosky.mediaTime',
    seconds: 41,
  })
  expect(first.text).toBe('This part! ▶︎ 0:41')
  expect(first.facets).toEqual([
    {
      // "This part! " is 11 bytes; the link is 11 more (3 + 3 + " 0:41")
      index: {byteStart: 11, byteEnd: 22},
      features: [
        {
          $type: 'app.bsky.richtext.facet#link',
          uri: expect.stringMatching(
            /^https:\/\/[^/]+\/profile\/did:plc:bob\/post\/3lvideo\?t=41$/,
          ),
        },
      ],
    },
  ])
  expect(second).not.toHaveProperty(['network.eurosky.mediaTime'])
  expect(second.text).toBe('And more')

  // the video's moments show the new comment before the AppView counts it
  expect(
    postedCommentsOn('at://did:plc:bob/app.bsky.feed.post/3lvideo'),
  ).toEqual([{uri: uris[0], seconds: 41}])
  forgetPostedComment(uris[0])
})

it('ignores an invalid media time', async () => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  const call = jest
    .fn<Promise<unknown>, [unknown, com.atproto.repo.applyWrites.$InputBody]>()
    .mockResolvedValue({})
  const client = {assertDid: 'did:plc:alice', call} as unknown as Client
  await post(new QueryClient(), {
    thread: {
      posts: [
        {
          id: '1',
          richtext: new RichText({text: 'Hi'}),
          labels: [],
          embed: {media: undefined, quote: undefined, link: undefined},
          shortenedGraphemeLength: 2,
        },
      ],
      threadgate: [{type: 'everybody'}],
      postgate: {
        $type: 'app.bsky.feed.postgate',
        createdAt: toDatetimeString(new Date()),
        post: 'at://did:plc:alice/app.bsky.feed.post/placeholder',
      },
    },
    mediaTime: {
      videoPostUri: 'at://did:plc:bob/app.bsky.feed.post/3lvideo',
      seconds: -1,
    },
    appviewClient: client,
    pdsClient: client,
    chatClient: client,
  })
  const value = (call.mock.calls[0][1].writes[0] as {value: object}).value
  expect(value).not.toHaveProperty(['network.eurosky.mediaTime'])
  expect(value).toHaveProperty('text', 'Hi')
  expect(
    postedCommentsOn('at://did:plc:bob/app.bsky.feed.post/3lvideo'),
  ).toEqual([])
})

/*
 * EUROSKY: a post that carries a tile. The card it is written with links to
 * the post itself by way of the tiles host and points at the tile; it is not
 * written at all while tiles are paused or for a tile whose author is not
 * verified.
 */
describe('a tile post', () => {
  const TILE = {
    uri: 'at://did:plc:author/ing.dasl.masl/minesweeper',
    cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
  }
  const write = () => {
    i18n.loadAndActivate({locale: 'en', messages: {}})
    const call = jest
      .fn<
        Promise<unknown>,
        [unknown, com.atproto.repo.applyWrites.$InputBody]
      >()
      .mockResolvedValue({})
    const client = {assertDid: 'did:plc:alice', call} as unknown as Client
    const draft: PostDraft = {
      id: '1',
      richtext: new RichText({text: 'Play this'}),
      labels: [],
      embed: {
        media: undefined,
        quote: undefined,
        link: {type: 'link', uri: TILE.uri},
      } as PostDraft['embed'],
      shortenedGraphemeLength: 9,
    }
    const result = post(new QueryClient(), {
      thread: {
        posts: [draft],
        threadgate: [{type: 'everybody'}],
        postgate: {
          $type: 'app.bsky.feed.postgate',
          createdAt: toDatetimeString(new Date()),
          post: 'at://did:plc:alice/app.bsky.feed.post/placeholder',
        },
      },
      appviewClient: client,
      pdsClient: client,
      chatClient: client,
    })
    return {result, call}
  }

  beforeEach(() => {
    jest.mocked(fetchResolveLinkQuery).mockResolvedValue({
      type: 'external',
      uri: TILE.uri,
      title: 'Minesweeper',
      description: 'Mind the mines.',
      thumb: undefined,
      tile: TILE,
    } as unknown as Awaited<ReturnType<typeof fetchResolveLinkQuery>>)
    jest.mocked(fetchTilesPaused).mockReset().mockResolvedValue(false)
    jest.mocked(fetchIsTrustedTile).mockReset().mockResolvedValue(true)
  })

  it('is a card that leads to the post itself and points at the tile', async () => {
    const {result, call} = write()
    const {uris} = await result
    const rkey = uris[0].split('/').at(-1)
    const writes = call.mock.calls[0][1].writes as {
      value: Record<string, unknown>
    }[]
    const record = writes.find(
      w => w.value.$type === 'app.bsky.feed.post',
    )!.value
    expect(record.embed).toEqual({
      $type: 'app.bsky.embed.external',
      external: {
        // By the poster's DID, which never changes, through the tiles host.
        uri: `https://tiles.mu.social/profile/did:plc:alice/post/${rkey}`,
        title: 'Minesweeper',
        description: 'Mind the mines.',
        thumb: undefined,
        tile: TILE,
      },
    })
    // The verdict was asked for the tile that is attached, and no other.
    expect(jest.mocked(fetchIsTrustedTile).mock.calls[0][2]).toBe(TILE)
  })

  it('is not written while tiles are paused', async () => {
    jest.mocked(fetchTilesPaused).mockResolvedValue({enabled: false})
    const {result, call} = write()
    await expect(result).rejects.toBeInstanceOf(TilesPausedError)
    expect(call).not.toHaveBeenCalled()
    expect(fetchIsTrustedTile).not.toHaveBeenCalled()
  })

  it('is not written for a tile whose author is not verified', async () => {
    jest.mocked(fetchIsTrustedTile).mockResolvedValue(false)
    const {result, call} = write()
    await expect(result).rejects.toBeInstanceOf(UntrustedTileAuthorError)
    expect(call).not.toHaveBeenCalled()
  })
})

/*
 * EUROSKY: the thread's topic goes on its first post as one more `tags`
 * entry; the post's text, hashtag included, is written as it is.
 */
describe('a post with a topic', () => {
  const write = async ({
    topic,
    replyTo,
  }: {
    topic: string | undefined
    replyTo?: string
  }) => {
    i18n.loadAndActivate({locale: 'en', messages: {}})
    const call = jest
      .fn<
        Promise<unknown>,
        [unknown, com.atproto.repo.applyWrites.$InputBody]
      >()
      .mockImplementation((method: unknown) => {
        if (method === com.atproto.repo.applyWrites) return Promise.resolve({})
        // resolveReply: the replied-to post
        return Promise.resolve({
          posts: [
            {
              uri: replyTo,
              cid: 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm',
              record: {},
            },
          ],
        })
      })
    const client = {assertDid: 'did:plc:alice', call} as unknown as Client
    const createDraft = (id: string, text: string): PostDraft => {
      const richtext = new RichText({text})
      richtext.detectFacetsWithoutResolution()
      return {
        id,
        richtext,
        labels: [],
        embed: {media: undefined, quote: undefined, link: undefined},
        shortenedGraphemeLength: text.length,
      }
    }
    await post(new QueryClient(), {
      thread: {
        posts: [
          createDraft('1', 'Dawn over the Spree #PhotoOfTheDay'),
          createDraft('2', 'And the bridge #PhotoOfTheDay'),
        ],
        threadgate: [{type: 'everybody'}],
        postgate: {
          $type: 'app.bsky.feed.postgate',
          createdAt: toDatetimeString(new Date()),
          post: 'at://did:plc:alice/app.bsky.feed.post/placeholder',
        },
      },
      replyTo,
      topic,
      appviewClient: client,
      pdsClient: client,
      chatClient: client,
    })
    const writes = call.mock.calls.find(
      ([method]) => method === com.atproto.repo.applyWrites,
    )![1].writes as {value: Record<string, unknown>}[]
    return writes.map(w => w.value)
  }

  it('writes the topic tag on the first post only', async () => {
    const [first, second] = await write({topic: '  Photo of the  Day '})
    expect(first.tags).toEqual(['social.eurosky.topic:Photo of the Day'])
    expect(first.text).toBe('Dawn over the Spree #PhotoOfTheDay')
    expect(second).not.toHaveProperty('tags')
  })

  it('writes no tag without a topic', async () => {
    const [first] = await write({topic: ''})
    expect(first).not.toHaveProperty('tags')
  })

  it('writes no tag on a reply: replies carry no topic', async () => {
    const [first] = await write({
      topic: 'Photo of the Day',
      replyTo: 'at://did:plc:bob/app.bsky.feed.post/3lroot',
    })
    expect(first).not.toHaveProperty('tags')
  })
})
