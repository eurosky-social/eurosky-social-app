import {
  interpretLabelValueDefinitions,
  moderatePost,
} from '@bsky/sdk/moderation'

import {createServiceClient} from '#/lib/lexClient'
import {getAppViewDid} from '#/features/appView/config'
import {type app, type com} from '#/lexicons'
import {
  fetchNewsLabels,
  NEWS_LABELER_DID,
  newsLabelerCallOptions,
  rankNewsTopics,
  withNewsLabels,
  withNewsLabelsInFeed,
} from './labels'

jest.mock('#/lib/lexClient', () => ({createServiceClient: jest.fn()}))
const mockEnv = {ENABLE_NEWS_TOPICS: true}
/* Getters, so the flag is read at call time and can change per test. */
jest.mock('#/env', () => ({
  BLUESKY_PROXY_DID: 'did:web:api.bsky.app',
  get ENABLE_NEWS_TOPICS() {
    return mockEnv.ENABLE_NEWS_TOPICS
  },
}))
jest.mock('#/lib/constants', () => ({
  NEWS_LABELER_DID: 'did:plc:hzjwybpjds675eb5f2pcygwy',
}))
jest.mock('#/features/appView/config', () => ({
  APP_VIEW_PRESETS: [
    {
      id: 'eurosky',
      url: 'https://api.eurosky.network',
      did: 'did:web:api.eurosky.network',
    },
  ],
  getAppViewDid: jest.fn(),
}))

const postUri = 'at://did:plc:author/app.bsky.feed.post/news'
const post: app.bsky.feed.defs.PostView = {
  uri: postUri,
  cid: 'bafyreier4bw4uezqpkrb6icsi2okglvvnrrle5fivkqoovfmafnu7ravge',
  author: {did: 'did:plc:author', handle: 'author.example.com'},
  record: {
    $type: 'app.bsky.feed.post',
    text: 'News post',
    createdAt: '2026-06-11T00:00:00.000Z',
  },
  indexedAt: '2026-06-11T00:00:00.000Z',
}

const governmentLabel: com.atproto.label.defs.Label = {
  src: NEWS_LABELER_DID,
  uri: postUri,
  val: 'government',
  cts: '2026-06-11T00:00:00.000Z',
}

/** The shape newslabeler.eurosky.social declares for its topics. */
const newsLabeler = {
  uri: `at://${NEWS_LABELER_DID}/app.bsky.labeler.service/self`,
  cid: 'bafyreia6fvl223vzkypm3tj6kmozuyv56bpbsz4hdboj6kymousevftlqm',
  creator: {did: NEWS_LABELER_DID, handle: 'newslabeler.eurosky.social'},
  indexedAt: '2026-06-11T00:00:00.000Z',
  policies: {
    labelValues: ['government'],
    labelValueDefinitions: [
      {
        identifier: 'government',
        severity: 'inform',
        blurs: 'none',
        defaultSetting: 'warn',
        adultOnly: false,
        locales: [{lang: 'en', name: 'government', description: 'IPTC topic'}],
      },
    ],
  },
} as unknown as app.bsky.labeler.defs.LabelerViewDetailed

describe('withNewsLabels', () => {
  it('adds the labeler labels for the post', () => {
    const labels = new Map([[postUri, [governmentLabel]]])
    expect(withNewsLabels(post, labels).labels).toEqual([governmentLabel])
  })

  it('does not repeat a label the appview already returned', () => {
    const labeled = {...post, labels: [governmentLabel]}
    const labels = new Map([[postUri, [governmentLabel]]])
    expect(withNewsLabels(labeled, labels)).toBe(labeled)
  })

  it('leaves posts without labels untouched', () => {
    expect(withNewsLabels(post, new Map())).toBe(post)
    expect(withNewsLabels(post, undefined)).toBe(post)
  })

  it('shows a topic as an informational label by default', () => {
    const labeled = withNewsLabels(
      post,
      new Map([[postUri, [governmentLabel]]]),
    )
    const decision = moderatePost(labeled, {
      userDid: undefined,
      prefs: {
        adultContentEnabled: false,
        labels: {},
        mutedWords: [],
        hiddenPosts: [],
        labelers: [{did: NEWS_LABELER_DID, labels: {}}],
      },
      labelDefs: {
        [NEWS_LABELER_DID]: interpretLabelValueDefinitions(newsLabeler),
      },
    })
    const ui = decision.ui('contentView')
    expect(
      ui.informs.map(cause => cause.type === 'label' && cause.label.val),
    ).toEqual(['government'])
    expect(ui.blur).toBe(false)
    expect(decision.ui('contentList').filter).toBe(false)
  })
})

describe('rankNewsTopics', () => {
  const postAt = (rkey: string): app.bsky.feed.defs.PostView => ({
    ...post,
    uri: `at://did:plc:author/app.bsky.feed.post/${rkey}`,
  })
  const label = (
    uri: string,
    val: string,
    src: string = NEWS_LABELER_DID,
  ): com.atproto.label.defs.Label => ({
    ...governmentLabel,
    uri: uri as com.atproto.label.defs.Label['uri'],
    val,
    src: src as com.atproto.label.defs.Label['src'],
  })

  it('ranks topics by how many posts carry them', () => {
    const posts = [postAt('a'), postAt('b'), postAt('c')]
    const labels = new Map([
      [posts[0].uri, [label(posts[0].uri, 'crime')]],
      [
        posts[1].uri,
        [label(posts[1].uri, 'government'), label(posts[1].uri, 'crime')],
      ],
      [posts[2].uri, [label(posts[2].uri, 'government')]],
      [`${posts[2].uri}-unshown`, [label(`${posts[2].uri}-unshown`, 'crime')]],
    ])
    const topics = rankNewsTopics(posts, labels)
    expect(topics.map(topic => [topic.label.val, topic.count])).toEqual([
      ['crime', 2],
      ['government', 2],
    ])
  })

  it('counts only the news labeler, once per post', () => {
    const labeled = {
      ...postAt('a'),
      labels: [
        label(postAt('a').uri, 'government'),
        label(postAt('a').uri, 'spam', 'did:plc:other'),
      ],
    }
    const labels = new Map([[labeled.uri, [label(labeled.uri, 'government')]]])
    expect(rankNewsTopics([labeled], labels)).toEqual([
      {label: labeled.labels[0], count: 1},
    ])
  })

  it('keeps the top few', () => {
    const p = postAt('a')
    const labels = new Map([
      [p.uri, ['a', 'b', 'c', 'd'].map(val => label(p.uri, val))],
    ])
    expect(rankNewsTopics([p], labels)).toHaveLength(3)
  })
})

describe('withNewsLabelsInFeed', () => {
  it('labels the posts that have topics', () => {
    const other = {...post, uri: `${postUri}-other` as typeof post.uri}
    const feed = [{post}, {post: other}]
    const next = withNewsLabelsInFeed(
      feed,
      new Map([[postUri, [governmentLabel]]]),
    )
    expect(next[0].post.labels).toEqual([governmentLabel])
    expect(next[1]).toBe(feed[1])
  })

  it('keeps the same array when nothing gains a label', () => {
    const feed = [{post}]
    expect(withNewsLabelsInFeed(feed, new Map())).toBe(feed)
  })
})

describe('fetchNewsLabels', () => {
  const call = jest.fn<
    Promise<{posts: app.bsky.feed.defs.PostView[]}>,
    [unknown, {uris: string[]}, unknown]
  >()
  beforeEach(() => {
    mockEnv.ENABLE_NEWS_TOPICS = true
    call.mockReset()
    jest.mocked(createServiceClient).mockReturnValue({call} as never)
  })

  it('reads the news labels through the Eurosky appview', async () => {
    jest.mocked(getAppViewDid).mockReturnValue('did:web:api.bsky.app')
    const other = {...governmentLabel, src: 'did:plc:other' as never}
    call.mockResolvedValue({
      posts: [{...post, labels: [governmentLabel, other]}],
    })
    const labels = await fetchNewsLabels([postUri])
    expect(createServiceClient).toHaveBeenCalledWith(
      'https://api.eurosky.network',
    )
    expect(call.mock.calls[0][2]).toEqual({labelers: [NEWS_LABELER_DID]})
    expect(labels.get(postUri)).toEqual([governmentLabel])
  })

  it('asks for at most 25 posts at once', async () => {
    jest.mocked(getAppViewDid).mockReturnValue('did:web:api.bsky.app')
    call.mockResolvedValue({posts: []})
    await fetchNewsLabels(Array.from({length: 30}, (_, i) => `${postUri}${i}`))
    expect(call.mock.calls.map(([, params]) => params.uris.length)).toEqual([
      25, 5,
    ])
  })

  it('skips the read when the reader already uses the Eurosky appview', async () => {
    jest.mocked(getAppViewDid).mockReturnValue('did:web:api.eurosky.network')
    expect((await fetchNewsLabels([postUri])).size).toBe(0)
    expect(call).not.toHaveBeenCalled()
  })

  it('reads nothing when the build does not enable news topics', async () => {
    mockEnv.ENABLE_NEWS_TOPICS = false
    jest.mocked(getAppViewDid).mockReturnValue('did:web:api.bsky.app')
    expect((await fetchNewsLabels([postUri])).size).toBe(0)
    expect(call).not.toHaveBeenCalled()
  })
})

describe('newsLabelerCallOptions', () => {
  const client = {labelers: new Set(['did:plc:subscribed'])} as never

  it('adds the news labeler to the subscriptions', () => {
    mockEnv.ENABLE_NEWS_TOPICS = true
    expect(newsLabelerCallOptions(client)).toEqual({
      labelers: ['did:plc:subscribed', NEWS_LABELER_DID],
    })
  })

  it('changes nothing when the build does not enable news topics', () => {
    mockEnv.ENABLE_NEWS_TOPICS = false
    expect(newsLabelerCallOptions(client)).toEqual({})
  })
})
