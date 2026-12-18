import {type ReaderItem} from '#/screens/PostThread/reader'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'

export type ConversationTab = 'replies' | 'quotes' | 'shares'

/** List items the conversation adds to the post thread. */
export type ConversationListItem =
  | {type: 'conversationTabs'; key: 'conversationTabs'}
  | {
      type: 'conversationPost'
      key: string
      post: app.bsky.feed.defs.PostView
    }
  | {type: 'conversationLoading'; key: string}
  | {type: 'conversationEmpty'; key: string; tab: ConversationTab}

export type PostThreadListItem = ReaderItem | ConversationListItem

export function isConversationItem(
  item: PostThreadListItem,
): item is ConversationListItem {
  return (
    item.type === 'conversationTabs' ||
    item.type === 'conversationPost' ||
    item.type === 'conversationLoading' ||
    item.type === 'conversationEmpty'
  )
}

/**
 * Orders the loaded replies below a publisher post. Each top-level reply moves
 * together with the replies beneath it. The author's own continuation stays
 * first, then replies from people the reader follows, then everyone else -
 * within each, by likes when asked (the API can't sort by likes, so this only
 * reorders what has loaded), otherwise in the server's order. Controls that
 * aren't replies (such as "show hidden replies") stay at the end.
 */
export function orderReplies<T extends ReaderItem>(
  items: T[],
  {byLikes, viewerDid}: {byLikes: boolean; viewerDid?: string},
): T[] {
  const groups: {head: T; items: T[]; index: number}[] = []
  const trailing: T[] = []
  for (const item of items) {
    const depth = 'depth' in item ? item.depth : undefined
    if (depth === 1 && item.type !== 'readMore') {
      groups.push({head: item, items: [item], index: groups.length})
    } else if (depth !== undefined && depth > 1 && groups.length) {
      groups[groups.length - 1].items.push(item)
    } else {
      trailing.push(item)
    }
  }

  const rank = (item: T) => {
    if (item.type !== 'threadPost') return 2
    if (item.value.opThread) return 0
    const author = item.value.post.author
    return author.viewer?.following && author.did !== viewerDid ? 1 : 2
  }
  const likes = (item: T) =>
    item.type === 'threadPost' ? (item.value.post.likeCount ?? 0) : 0

  groups.sort(
    (x, y) =>
      rank(x.head) - rank(y.head) ||
      (byLikes ? likes(y.head) - likes(x.head) : 0) ||
      x.index - y.index,
  )
  return [...groups.flatMap(group => group.items), ...trailing]
}

/**
 * The post thread's list with the conversation in place: everything up to the
 * publisher post, the tabs, then the selected tab's content. Replies keep the
 * thread's own items (reply prompt first); quotes and shares are flat posts.
 */
export function conversationItems(
  items: ReaderItem[],
  {
    tab,
    byLikes,
    viewerDid,
    quotes,
    shares,
  }: {
    tab: ConversationTab
    byLikes: boolean
    viewerDid?: string
    quotes: {posts: app.bsky.feed.defs.PostView[]; isLoading: boolean}
    shares: {posts: app.bsky.feed.defs.PostView[]; isLoading: boolean}
  },
): PostThreadListItem[] {
  const anchorIndex = items.findIndex(
    item => 'depth' in item && item.depth === 0,
  )
  const head: PostThreadListItem[] = [
    ...items.slice(0, anchorIndex + 1),
    {type: 'conversationTabs', key: 'conversationTabs'},
  ]
  const below = items.slice(anchorIndex + 1)

  if (tab === 'replies') {
    const prompt = below.filter(item => item.type === 'replyComposer')
    const replies = orderReplies(
      below.filter(item => item.type !== 'replyComposer'),
      {byLikes, viewerDid},
    )
    return [
      ...head,
      ...prompt,
      ...(replies.length
        ? replies
        : [{type: 'conversationEmpty', key: 'empty:replies', tab} as const]),
    ]
  }

  const source = tab === 'quotes' ? quotes : shares
  if (source.isLoading) {
    return [...head, {type: 'conversationLoading', key: `loading:${tab}`}]
  }
  if (!source.posts.length) {
    return [...head, {type: 'conversationEmpty', key: `empty:${tab}`, tab}]
  }
  return [
    ...head,
    ...source.posts.map(post => ({
      type: 'conversationPost' as const,
      key: `${tab}:${post.uri}`,
      post,
    })),
  ]
}

/**
 * Posts sharing the publisher's article, without the publisher's own post and
 * without replies or quotes, which the other tabs already show.
 */
export function sharesOf(
  posts: app.bsky.feed.defs.PostView[],
  anchorUri: string,
): app.bsky.feed.defs.PostView[] {
  return posts.filter(post => {
    if (post.uri === anchorUri) return false
    if (
      bsky.isType(app.bsky.feed.post, post.record) &&
      post.record.reply?.root.uri === anchorUri
    ) {
      return false
    }
    return quotedUri(post.embed) !== anchorUri
  })
}

function quotedUri(embed: app.bsky.feed.defs.PostView['embed']) {
  const record = bsky.isType(app.bsky.embed.recordWithMedia.view, embed)
    ? embed.record.record
    : bsky.isType(app.bsky.embed.record.view, embed)
      ? embed.record
      : undefined
  return record && 'uri' in record ? record.uri : undefined
}
