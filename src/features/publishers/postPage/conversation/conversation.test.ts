import {type ReaderItem} from '#/screens/PostThread/reader'
import {conversationItems, orderReplies, sharesOf} from './conversation'

const VIEWER = 'did:plc:viewer'

function reply(
  key: string,
  {
    depth = 1,
    likes = 0,
    followed = false,
    opThread = false,
    author = `did:plc:${key}`,
  }: {
    depth?: number
    likes?: number
    followed?: boolean
    opThread?: boolean
    author?: string
  } = {},
) {
  return {
    type: 'threadPost',
    key,
    uri: `at://${author}/app.bsky.feed.post/${key}`,
    depth,
    value: {
      opThread,
      post: {
        uri: `at://${author}/app.bsky.feed.post/${key}`,
        likeCount: likes,
        author: {
          did: author,
          viewer: followed ? {following: 'at://follow'} : {},
        },
      },
    },
  } as unknown as ReaderItem
}

const anchor = reply('anchor', {depth: 0})
const parent = reply('parent', {depth: -1})
const composer = {type: 'replyComposer', key: 'composer'} as ReaderItem
const showOther = {
  type: 'showOtherReplies',
  key: 'other',
  onPress: () => {},
} as ReaderItem

const keys = (items: {key: string}[]) => items.map(item => item.key)

describe('orderReplies', () => {
  it('keeps each reply together with the replies beneath it', () => {
    const items = [
      reply('a'),
      reply('a1', {depth: 2}),
      reply('b', {followed: true}),
      reply('b1', {depth: 2}),
    ]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['b', 'b1', 'a', 'a1'])
  })

  it('pins replies from people the reader follows above everyone else', () => {
    const items = [reply('a'), reply('b', {followed: true}), reply('c')]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['b', 'a', 'c'])
  })

  it("keeps the author's own continuation above everything", () => {
    const items = [
      reply('a', {followed: true}),
      reply('op', {opThread: true}),
      reply('c'),
    ]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['op', 'a', 'c'])
  })

  it("doesn't count the reader's own replies as followed", () => {
    const items = [reply('a'), reply('mine', {followed: true, author: VIEWER})]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['a', 'mine'])
  })

  it('orders by likes within each group when asked', () => {
    const items = [
      reply('a', {likes: 1}),
      reply('b', {likes: 9}),
      reply('f1', {followed: true, likes: 2}),
      reply('f2', {followed: true, likes: 5}),
    ]
    expect(
      keys(orderReplies(items, {byLikes: true, viewerDid: VIEWER})),
    ).toEqual(['f2', 'f1', 'b', 'a'])
  })

  it("keeps the server's order otherwise", () => {
    const items = [reply('a', {likes: 1}), reply('b', {likes: 9})]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['a', 'b'])
  })

  it('leaves trailing controls such as hidden replies at the end', () => {
    const items = [reply('a'), showOther, reply('b', {followed: true})]
    expect(
      keys(orderReplies(items, {byLikes: false, viewerDid: VIEWER})),
    ).toEqual(['b', 'a', 'other'])
  })
})

describe('conversationItems', () => {
  const thread = [
    parent,
    anchor,
    composer,
    reply('a'),
    reply('b', {followed: true}),
  ]
  const base = {
    viewerDid: VIEWER,
    byLikes: false,
    quotes: {posts: [], isLoading: false},
    shares: {posts: [], isLoading: false},
  }

  it('puts the tabs straight after the publisher post', () => {
    expect(
      keys(conversationItems(thread, {...base, tab: 'replies'})).slice(0, 3),
    ).toEqual(['parent', 'anchor', 'conversationTabs'])
  })

  it('shows the reply prompt above the ordered replies', () => {
    expect(
      keys(conversationItems(thread, {...base, tab: 'replies'})).slice(3),
    ).toEqual(['composer', 'b', 'a'])
  })

  it('orders the replies by likes when asked', () => {
    const items = conversationItems(
      [anchor, reply('a', {likes: 1}), reply('b', {likes: 9})],
      {...base, tab: 'replies', byLikes: true},
    )
    expect(keys(items).slice(-2)).toEqual(['b', 'a'])
  })

  it('says when there are no replies yet', () => {
    const items = conversationItems([anchor, composer], {
      ...base,
      tab: 'replies',
    })
    expect(items.at(-1)).toMatchObject({
      type: 'conversationEmpty',
      tab: 'replies',
    })
  })

  it('swaps the replies for quote posts on the Quotes tab', () => {
    const quote = {uri: 'at://did:plc:q/app.bsky.feed.post/q'}
    const items = conversationItems(thread, {
      ...base,
      tab: 'quotes',
      quotes: {posts: [quote as never], isLoading: false},
    })
    expect(items.slice(3)).toEqual([
      {type: 'conversationPost', key: `quotes:${quote.uri}`, post: quote},
    ])
  })

  it('shows loading and empty states for the other tabs', () => {
    expect(
      conversationItems(thread, {
        ...base,
        tab: 'shares',
        shares: {posts: [], isLoading: true},
      }).at(-1),
    ).toMatchObject({type: 'conversationLoading'})
    expect(
      conversationItems(thread, {...base, tab: 'shares'}).at(-1),
    ).toMatchObject({type: 'conversationEmpty', tab: 'shares'})
  })
})

describe('sharesOf', () => {
  const ANCHOR = 'at://did:plc:publisher/app.bsky.feed.post/story'
  function post(
    key: string,
    {record = {}, embed}: {record?: object; embed?: object} = {},
  ) {
    return {
      uri: `at://did:plc:${key}/app.bsky.feed.post/${key}`,
      record: {$type: 'app.bsky.feed.post', text: '', ...record},
      embed,
    } as never
  }

  it("leaves out the publisher's own post", () => {
    const own = {...(post('own') as object), uri: ANCHOR} as never
    expect(sharesOf([own, post('a')], ANCHOR).map(p => p.uri)).toEqual([
      'at://did:plc:a/app.bsky.feed.post/a',
    ])
  })

  it('leaves out replies, which the Replies tab already shows', () => {
    const replyToStory = post('r', {
      record: {reply: {root: {uri: ANCHOR}, parent: {uri: ANCHOR}}},
    })
    expect(sharesOf([replyToStory, post('a')], ANCHOR)).toHaveLength(1)
  })

  it('leaves out quotes, which the Quotes tab already shows', () => {
    const quote = post('q', {
      embed: {
        $type: 'app.bsky.embed.record#view',
        record: {$type: 'app.bsky.embed.record#viewRecord', uri: ANCHOR},
      },
    })
    const quoteWithMedia = post('qm', {
      embed: {
        $type: 'app.bsky.embed.recordWithMedia#view',
        record: {
          $type: 'app.bsky.embed.record#view',
          record: {$type: 'app.bsky.embed.record#viewRecord', uri: ANCHOR},
        },
        media: {$type: 'app.bsky.embed.images#view', images: []},
      },
    })
    expect(sharesOf([quote, quoteWithMedia, post('a')], ANCHOR)).toHaveLength(1)
  })
})
