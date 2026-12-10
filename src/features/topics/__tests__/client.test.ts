import {type Client, getMain, XrpcResponseError} from '@atproto/lex'
import {beforeEach, describe, expect, it, jest} from '@jest/globals'

import {app, social} from '#/lexicons'
import {
  feedUriOfDescriptor,
  fetchTopicPostsPage,
  getTopic,
  getTopicOfFeed,
  isFeedGeneratorUri,
  searchQueryOf,
  searchTopics,
  type TopicView,
} from '../client'

const mockCall =
  jest.fn<(method: unknown, params: unknown) => Promise<unknown>>()
const mockCreateServiceClient = jest.fn((_service: string) => ({
  call: mockCall,
}))
jest.mock('#/lib/lexClient', () => ({
  createServiceClient: (service: string) => mockCreateServiceClient(service),
}))

const PHOTO: TopicView = {
  topic: 'photooftheday',
  displayName: 'Photo of the Day',
  tag: 'social.eurosky.topic:Photo of the Day',
  postCount: 66,
  authorCount: 12,
  topicPostCount: 40,
}

function topicNotFound() {
  const body = {error: 'TopicNotFound', message: 'nobody has used this topic'}
  return new XrpcResponseError(
    getMain(social.eurosky.topic.getTopic),
    new Response(JSON.stringify(body), {
      status: 400,
      headers: {'content-type': 'application/json'},
    }),
    {encoding: 'application/json', body},
  )
}

beforeEach(() => {
  mockCall.mockReset()
})

describe('the topics service', () => {
  it('is asked at its configured address', async () => {
    mockCall.mockResolvedValue({topics: [PHOTO]})
    await searchTopics('Photo of')
    expect(mockCreateServiceClient).toHaveBeenCalledWith(
      'https://topics.eurosky.tech',
    )
  })

  it('suggests topics for what was typed', async () => {
    mockCall.mockResolvedValue({topics: [PHOTO]})
    await expect(searchTopics('Photo of')).resolves.toEqual([PHOTO])
    expect(mockCall).toHaveBeenCalledWith(social.eurosky.topic.searchTopics, {
      q: 'Photo of',
      limit: 8,
    })
  })

  it('names the topic a hashtag spells', async () => {
    mockCall.mockResolvedValue({topic: PHOTO})
    await expect(getTopic('PhotoOfTheDay')).resolves.toEqual(PHOTO)
  })

  it('answers no topic for one nobody has used', async () => {
    mockCall.mockRejectedValue(topicNotFound())
    await expect(getTopic('Brand new')).resolves.toBeNull()
  })

  it('passes on other failures, such as the service being down', async () => {
    const down = new TypeError('Network request failed')
    mockCall.mockRejectedValue(down)
    await expect(getTopic('Photo')).rejects.toBe(down)
  })
})

const TOPIC_FEED =
  'at://did:plc:5ciohp4bj4mx55rvr3zybnfw/app.bsky.feed.generator/t-25f3aeb51f1cc784'

describe('the topic of a feed', () => {
  it('is asked for by the feed', async () => {
    mockCall.mockResolvedValue({topic: {...PHOTO, feed: TOPIC_FEED}})
    await expect(getTopicOfFeed(TOPIC_FEED)).resolves.toEqual({
      ...PHOTO,
      feed: TOPIC_FEED,
    })
    expect(mockCall).toHaveBeenCalledWith(social.eurosky.topic.getTopic, {
      feed: TOPIC_FEED,
    })
  })

  it("is none for a feed that is no topic's", async () => {
    mockCall.mockRejectedValue(topicNotFound())
    await expect(
      getTopicOfFeed('at://did:plc:other/app.bsky.feed.generator/whats-hot'),
    ).resolves.toBeNull()
  })

  it('is never asked for timelines or lists', async () => {
    for (const feed of [
      'following',
      'at://did:plc:other/app.bsky.graph.list/3kabc',
      `${TOPIC_FEED}/more`,
    ]) {
      await expect(getTopicOfFeed(feed)).resolves.toBeNull()
    }
    expect(mockCall).not.toHaveBeenCalled()
  })

  it('knows a feed generator by its at-uri', () => {
    expect(isFeedGeneratorUri(TOPIC_FEED)).toBe(true)
    expect(isFeedGeneratorUri('at:///app.bsky.feed.generator/t-1')).toBe(false)
    expect(isFeedGeneratorUri('at://did:plc:x/app.bsky.feed.generator/')).toBe(
      false,
    )
  })

  it('reads the custom feed a home feed shows', () => {
    expect(feedUriOfDescriptor(`feedgen|${TOPIC_FEED}`)).toBe(TOPIC_FEED)
    expect(feedUriOfDescriptor('following')).toBeUndefined()
    expect(
      feedUriOfDescriptor('list|at://did:plc:x/app.bsky.graph.list/3kabc'),
    ).toBeUndefined()
    expect(feedUriOfDescriptor(undefined)).toBeUndefined()
  })
})

describe('what the type-ahead asks for', () => {
  it('is what was typed, trimmed', () => {
    expect(searchQueryOf('  Photo of ')).toBe('Photo of')
  })

  it('is nothing for spaces or punctuation only', () => {
    expect(searchQueryOf('   ')).toBeUndefined()
    expect(searchQueryOf('#?!')).toBeUndefined()
  })

  it('fits in the 100 bytes the service takes', () => {
    const q = searchQueryOf('👩‍💻'.repeat(20))!
    expect(new TextEncoder().encode(q).length).toBeLessThanOrEqual(100)
    expect(q.length).toBeGreaterThan(0)
  })
})

describe("a page of a topic's posts", () => {
  const appviewCall =
    jest.fn<(method: unknown, params: unknown) => Promise<unknown>>()
  const appview = {call: appviewCall} as unknown as Client
  const post = (rkey: string) => ({
    uri: `at://did:plc:alice/app.bsky.feed.post/${rkey}`,
  })

  beforeEach(() => {
    appviewCall.mockReset()
  })

  it("loads the service's posts from the AppView, newest first", async () => {
    mockCall.mockResolvedValue({
      feed: [
        {post: post('3c').uri},
        {post: post('3b').uri},
        {post: post('3a').uri},
      ],
      cursor: 'next',
    })
    // The AppView answers in its own order and leaves out a deleted post.
    appviewCall.mockResolvedValue({posts: [post('3a'), post('3c')]})

    const page = await fetchTopicPostsPage({
      topic: 'Photo of the Day',
      cursor: 'prev',
      appview,
    })

    expect(mockCall).toHaveBeenCalledWith(social.eurosky.topic.getTopicPosts, {
      topic: 'Photo of the Day',
      limit: 25,
      cursor: 'prev',
    })
    expect(appviewCall).toHaveBeenCalledWith(app.bsky.feed.getPosts, {
      uris: [post('3c').uri, post('3b').uri, post('3a').uri],
    })
    expect(page).toEqual({posts: [post('3c'), post('3a')], cursor: 'next'})
  })

  it('ends without asking the AppView when the topic has no more posts', async () => {
    mockCall.mockResolvedValue({feed: [], cursor: 'stale'})
    await expect(
      fetchTopicPostsPage({topic: 'Photo', appview}),
    ).resolves.toEqual({posts: [], cursor: undefined})
    expect(appviewCall).not.toHaveBeenCalled()
  })
})
