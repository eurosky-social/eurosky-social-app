import {useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {usePostQuotesQuery} from '#/state/queries/post-quotes'
import {useSession} from '#/state/session'
import {Post} from '#/view/com/post/Post'
import {ThreadComposePromptPill} from '#/screens/PostThread/components/ThreadComposePrompt'
import {OUTER_SPACE} from '#/screens/PostThread/const'
import {type ReaderItem} from '#/screens/PostThread/reader'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {WhoCanReply} from '#/components/WhoCanReply'
import {PRODUCT} from '#/config/product'
import {useArticleDiscussionQuery} from '#/features/news/queries'
import {publisherThreadArticle} from '#/features/publishers/threadArticle'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {STORY_COLUMN_MAX_WIDTH} from '../parts'
import {publisherStoryKind} from '../storyKind'
import {
  conversationItems,
  type ConversationListItem,
  type ConversationTab,
  isConversationItem,
  type PostThreadListItem,
  sharesOf,
} from './conversation'
import {ConversationTabs} from './ConversationTabs'

/**
 * Thread rows sit in the story's reading column: the column plus the row's
 * own side padding, so reply text lines up with the story text.
 */
const THREAD_COLUMN_MAX_WIDTH = STORY_COLUMN_MAX_WIDTH + OUTER_SPACE * 2

type RenderItem = (info: {item: ReaderItem; index: number}) => React.ReactNode

/**
 * The news post page around the post thread's list. Every row except a
 * publisher story's wide media sits in the reading column, and below a
 * publisher post the conversation becomes Replies, Quotes and Shares tabs.
 * Elsewhere (the social product) the list passes through unchanged.
 */
export function usePublisherPostPage({
  items,
  view,
  sort,
  setSort,
  onReply,
}: {
  items: ReaderItem[]
  view: string
  sort: string
  setSort: (sort: string) => void
  /** Opens the composer to reply to the post. */
  onReply: () => void
}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {currentAccount, hasSession} = useSession()
  const [tab, setTab] = useState<ConversationTab>('replies')
  const [byLikes, setByLikes] = useState(false)

  const news = PRODUCT.id === 'news'
  const anchor = items.find(
    (item): item is Extract<ReaderItem, {type: 'threadPost'}> =>
      item.type === 'threadPost' && item.depth === 0,
  )
  const article =
    news && anchor && view !== 'reader'
      ? publisherThreadArticle(anchor)
      : undefined
  const kind = article ? publisherStoryKind(article) : undefined
  const conversation = !!kind
  const shareUrl = kind === 'article' ? article?.url : undefined
  /* Shares come from search, which is only available to signed-in readers. */
  const showShares = conversation && hasSession && !!shareUrl
  const activeTab = tab === 'shares' && !showShares ? 'replies' : tab

  const quotesQuery = usePostQuotesQuery(anchor?.uri, {
    quoteSort: 'top',
    enabled: conversation && activeTab === 'quotes',
  })
  const sharesQuery = useArticleDiscussionQuery({
    url: shareUrl ?? '',
    publisherDid: anchor?.value.post.author.did,
    enabled: showShares && activeTab === 'shares',
  })
  const quotes =
    quotesQuery.data?.pages
      .flatMap(page => page.posts)
      .filter(post => bsky.isType(app.bsky.feed.post, post.record)) ?? []
  const shares =
    anchor && sharesQuery.data
      ? sharesOf(sharesQuery.data.posts, anchor.uri)
      : []

  const listItems: PostThreadListItem[] = conversation
    ? conversationItems(items, {
        tab: activeTab,
        byLikes,
        viewerDid: currentAccount?.did,
        quotes: {posts: quotes, isLoading: quotesQuery.isLoading},
        shares: {posts: shares, isLoading: sharesQuery.isLoading},
      })
    : items

  const renderConversationItem = (item: ConversationListItem) => {
    switch (item.type) {
      case 'conversationTabs':
        return (
          <View>
            <ConversationTabs
              tab={activeTab}
              onTabChange={setTab}
              replyCount={anchor?.value.post.replyCount ?? 0}
              quoteCount={anchor?.value.post.quoteCount ?? 0}
              showShares={showShares}
            />
          </View>
        )
      case 'conversationPost':
        return <Post post={item.post} />
      case 'conversationLoading':
        return (
          <View style={[a.py_2xl, a.align_center]}>
            <Loader size="xl" />
          </View>
        )
      case 'conversationEmpty':
        return <ConversationEmpty tab={item.tab} />
    }
  }

  const renderItem = (render: RenderItem) =>
    function renderPostPageItem({
      item,
      index,
    }: {
      item: PostThreadListItem
      index: number
    }) {
      const rendered = isConversationItem(item)
        ? renderConversationItem(item)
        : render({item, index})
      /*
       * The reply prompt, with who can reply beside it where it matters. It
       * sits under the tabs' hairline with the same spacing as the story's
       * cells: 16px above, 12px between, 16px below. Phones keep their
       * prompt pinned to the bottom of the screen, so only who can reply
       * shows here.
       */
      const node =
        conversation && anchor && item.type === 'replyComposer' ? (
          <View style={[a.pb_lg, a.gap_xs, gtMobile ? a.pt_sm : a.pt_lg]}>
            {gtMobile && (
              /* The pill's own padding brings its avatar to the text edge. */
              <View style={[{paddingHorizontal: OUTER_SPACE - a.p_sm.padding}]}>
                <ThreadComposePromptPill onPress={onReply} />
              </View>
            )}
            <View style={[a.flex_row, {paddingHorizontal: OUTER_SPACE}]}>
              <WhoCanReply
                post={anchor.value.post}
                isThreadAuthor={
                  anchor.value.post.author.did === currentAccount?.did
                }
              />
            </View>
          </View>
        ) : (
          rendered
        )
      if (!news) return node
      /*
       * Every row sits in the reading column. On wider screens the column has
       * hairline sides, so each row's dividers join up like Discover's grid.
       */
      return (
        <View
          style={[
            a.w_full,
            a.self_center,
            {maxWidth: THREAD_COLUMN_MAX_WIDTH},
            gtMobile && [a.border_l, a.border_r, t.atoms.border_contrast_low],
          ]}>
          {node}
        </View>
      )
    }

  const onEndReached = () => {
    if (
      activeTab === 'quotes' &&
      quotesQuery.hasNextPage &&
      !quotesQuery.isFetchingNextPage
    ) {
      void quotesQuery.fetchNextPage()
    }
  }

  /*
   * Reply order for the header menu. Publisher posts add Most liked, which asks
   * for top replies and re-sorts the loaded ones by likes; picking any other
   * order turns it off. Other threads keep the plain thread sort.
   */
  const setReplySort = (next: string) => {
    setByLikes(false)
    if (next !== sort) setSort(next)
  }
  const mostLiked = conversation
    ? {
        selected: byLikes,
        onSelect: () => {
          setByLikes(true)
          if (sort !== 'top') setSort('top')
        },
      }
    : undefined

  return {
    items: listItems,
    renderItem,
    onEndReached,
    setSort: conversation ? setReplySort : setSort,
    mostLiked,
  }
}

function ConversationEmpty({tab}: {tab: ConversationTab}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const message =
    tab === 'replies'
      ? l`No replies yet.`
      : tab === 'quotes'
        ? l`No one has quoted this post yet.`
        : l`No one else has shared this article yet.`
  return (
    <View
      testID={`conversationEmpty-${tab}`}
      style={[a.py_2xl, {paddingHorizontal: OUTER_SPACE}]}>
      <Text style={[a.text_md, a.text_center, t.atoms.text_contrast_medium]}>
        {message}
      </Text>
    </View>
  )
}
