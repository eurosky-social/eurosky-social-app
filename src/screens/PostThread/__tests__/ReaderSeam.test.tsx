import {Text} from 'react-native'
import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render} from '@testing-library/react-native'

import {ReaderSeam} from '#/screens/PostThread/components/ReaderSeam'
import {type ThreadPostItem} from '#/screens/PostThread/reader'
import {
  type FeedItem,
  FeedItemProvider,
  useFeedItemFeedback,
} from '#/features/feedFeedback'

/*
 * The real module pulls in the whole feed stack, so this stands in for it with
 * the same context shape.
 */
jest.mock('#/features/feedFeedback', () => {
  const {createContext, useContext} =
    jest.requireActual<typeof import('react')>('react')
  const feedItemContext = createContext<unknown>(undefined)
  return {
    FeedItemProvider: feedItemContext.Provider,
    useFeedItemFeedback: () => ({item: useContext(feedItemContext)}),
    useFeedFeedbackContext: () => ({feedDescriptor: undefined}),
  }
})
jest.mock('react-native-reanimated', () => {
  const {FlatList, View} =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {
    __esModule: true,
    default: {FlatList, View},
    FadeIn: {duration: () => undefined},
  }
})
jest.mock('#/screens/PostThread/components/ReaderSeamControls', () => ({
  ReaderSeamReplies: () => <MockFeedItemProbe testID="replies" />,
}))
jest.mock('#/screens/PostThread/components/ThreadComposePrompt', () => ({
  ThreadComposePromptPill: () => null,
}))
jest.mock('#/state/cache/post-shadow', () => ({
  POST_TOMBSTONE: Symbol('tombstone'),
  usePostShadow: (post: unknown) => post,
  getShadowedPostRecord: (_post: unknown, record: unknown) => record,
}))
jest.mock('#/state/queries/post', () => ({
  usePostLikeMutationQueue: () => [jest.fn(), jest.fn()],
  usePostRepostMutationQueue: () => [jest.fn(), jest.fn()],
}))
jest.mock('#/state/session', () => ({
  useRequireAuth: () => (fn: () => void) => fn(),
}))
jest.mock('#/lib/hooks/useOpenComposer', () => ({
  useOpenComposer: () => ({openComposer: jest.fn()}),
}))
jest.mock('#/lib/custom-animations/CountWheel', () => ({
  CountWheel: () => null,
}))
jest.mock('#/lib/custom-animations/LikeIcon', () => ({
  AnimatedLikeIcon: () => null,
}))
jest.mock('#/components/PostControls/PostControlButton', () => ({
  PostControlButton: ({children}: {children: React.ReactNode}) => children,
  PostControlButtonIcon: () => null,
  PostControlButtonText: () => null,
}))
jest.mock('#/components/PostControls/RepostButton', () => ({
  RepostButton: () => null,
}))
jest.mock('#/components/PostControls/util', () => ({
  useFormatPostStatCount: () => (count: number) => String(count),
}))
jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('#/components/icons/Reply', () => ({Reply: () => null}))

function MockFeedItemProbe({testID}: {testID: string}) {
  const {item} = useFeedItemFeedback()
  return <Text testID={testID}>{item?.uri ?? 'none'}</Text>
}

const i18n = setupI18n({locale: 'en', messages: {en: {}}})

const anchorUri = 'at://did:plc:author/app.bsky.feed.post/3kanchor'
const anchorFeedItem: FeedItem = {
  uri: anchorUri,
  authorDid: 'did:plc:author',
  feedContext: 'context',
  reqId: 'req',
  via: {
    uri: 'at://did:plc:reposter/app.bsky.feed.repost/3krepost',
    cid: 'bafyrepost',
  },
}

const post = {
  uri: anchorUri,
  value: {
    post: {
      uri: anchorUri,
      cid: 'bafyanchor',
      author: {did: 'did:plc:author', handle: 'author.test', viewer: {}},
      record: {text: 'Anchor', createdAt: '2026-11-30T00:00:00.000Z'},
      likeCount: 0,
      repostCount: 0,
      quoteCount: 0,
      viewer: {},
    },
  },
  moderation: {},
} as unknown as ThreadPostItem

it("doesn't give the anchor's feed item to the replies in its seam", () => {
  const screen = render(
    <I18nProvider i18n={i18n}>
      <FeedItemProvider value={anchorFeedItem}>
        <MockFeedItemProbe testID="anchor" />
        <ReaderSeam
          post={post}
          expanded
          hiddenReplyCount={2}
          continuationUri="at://did:plc:author/app.bsky.feed.post/3knext"
          href="/profile/author.test/post/3kanchor"
          sort="top"
          onToggle={jest.fn()}
        />
      </FeedItemProvider>
    </I18nProvider>,
  )

  expect(screen.getByTestId('anchor')).toHaveTextContent(anchorUri)
  expect(screen.getByTestId('replies')).toHaveTextContent('none')
})
