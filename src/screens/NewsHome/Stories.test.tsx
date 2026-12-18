import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {act, render, screen} from '@testing-library/react-native'

import {NewsStories} from './Stories'

jest.mock('#/components/Layout', () => ({
  Content: (require('react-native') as typeof import('react-native')).View,
}))
jest.mock('#/components/Loader', () => ({Loader: () => null}))
jest.mock('#/components/news/PageHeader', () => ({PageHeader: () => null}))
jest.mock('#/components/news/section', () => ({
  PAGE_CONTENT_WIDTH: 1400,
  SectionColumn: ({children}: {children: React.ReactNode}) => children,
  useSectionPagePadding: () => 16,
}))
jest.mock('#/features/product/layout/usePageGeometry', () => ({
  usePageGeometry: () => ({width: 1200}),
}))
jest.mock('#/features/newsCards/FrontPage/BoxGrid', () => ({CELL_PADDING: 20}))
jest.mock('#/features/newsCards/FrontPage/useFrontPageColumns', () => ({
  FrontPageWidth: (require('react') as typeof import('react')).createContext(
    undefined,
  ),
}))
jest.mock('#/lib/hooks/useInfiniteScroll', () => ({
  useInfiniteScroll: () => ({sentinel: null}),
}))
jest.mock('#/state/preferences/moderation-opts', () => ({
  useModerationOpts: () => ({}),
}))
jest.mock('#/features/articles/moderation', () => ({
  articleModeration: () => ({filter: false}),
}))
jest.mock('#/features/publishers/articles', () => ({
  articlesFromPublisherFeed: () => mockArticles,
  isReadableArticle: () => true,
}))
jest.mock('#/features/newsPreferences/languages', () => ({
  useNewsLanguages: () => ['en'],
}))
jest.mock('#/features/newsPreferences/excluded', () => ({
  useExcludedPublications: () => new Set(),
}))
jest.mock('#/state/queries/post-feed', () => ({
  usePostFeedQuery: () => mockFeed,
}))
jest.mock('./ShortsRow', () => ({
  HomeShortsRow: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="homeShortsRow" />
  },
}))
jest.mock('#/features/newsCards/FrontPage', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {
    FrontPage: ({shorts}: {shorts?: React.ReactNode}) => (
      <View testID="frontPage">{shorts}</View>
    ),
    FrontPageSkeleton: () => <View testID="frontPageSkeleton" />,
  }
})
jest.mock('#/features/newsCards/FrontPage/SectionedFrontPage', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {
    SectionedFrontPage: ({
      shorts,
      mode,
      complete,
    }: {
      shorts?: React.ReactNode
      mode: string
      complete?: boolean
    }) => (
      <View testID="sectionedFrontPage" accessibilityHint={mode}>
        {complete ? <View testID="feedComplete" /> : null}
        {shorts}
      </View>
    ),
  }
})

let mockArticles: object[] = []
let mockFeed: Record<string, unknown> = {}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  mockArticles = [{item: {uri: 'at://did:plc:pub/app.bsky.feed.post/1'}}]
  mockFeed = {isPending: false, data: {pages: [{slices: []}]}}
})

function stories() {
  return (
    <I18nProvider i18n={i18n}>
      <NewsStories />
    </I18nProvider>
  )
}
function renderStories() {
  return render(stories())
}
/** The prefetch waits for the frame that paints the stories just loaded. */
const nextFrame = () =>
  act(
    () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())),
  )

it('lays Discover out as a sectioned front page with Shorts', () => {
  renderStories()
  const page = screen.getByTestId('sectionedFrontPage')
  expect(page.props.accessibilityHint).toBe('discover')
  expect(screen.getByTestId('homeShortsRow')).toBeTruthy()
})

it('keeps Following personal: following mode without Shorts', () => {
  render(
    <I18nProvider i18n={i18n}>
      <NewsStories publisherDids={['did:plc:pub']} />
    </I18nProvider>,
  )
  expect(screen.getByTestId('sectionedFrontPage').props.accessibilityHint).toBe(
    'following',
  )
  expect(screen.queryByTestId('homeShortsRow')).toBeNull()
})

it('tells the page when the feed has no more stories', () => {
  mockFeed = {...mockFeed, hasNextPage: false}
  renderStories()
  expect(screen.getByTestId('feedComplete')).toBeTruthy()
})

it('shows skeleton cards while the first page loads', () => {
  mockFeed = {isPending: true}
  renderStories()
  expect(screen.getByTestId('frontPageSkeleton')).toBeTruthy()
  expect(screen.queryByTestId('sectionedFrontPage')).toBeNull()
})

it('fetches the next pages straight away so Discover can build its sections', async () => {
  const fetchNextPage = jest.fn()
  mockArticles = Array.from({length: 30}, (_, i) => ({
    item: {uri: `at://did:plc:pub/app.bsky.feed.post/${i}`},
  }))
  mockFeed = {...mockFeed, hasNextPage: true, fetchNextPage}
  const view = renderStories()
  await nextFrame()
  expect(fetchNextPage).toHaveBeenCalledTimes(1)
  /* A page from the feed's queues can arrive without a render in between. */
  mockFeed = {
    ...mockFeed,
    data: {pages: [{slices: []}, {slices: []}]},
  }
  view.rerender(stories())
  await nextFrame()
  expect(fetchNextPage).toHaveBeenCalledTimes(2)
})

it('does not prefetch for Following', async () => {
  const fetchNextPage = jest.fn()
  mockArticles = Array.from({length: 30}, (_, i) => ({
    item: {uri: `at://did:plc:pub/app.bsky.feed.post/${i}`},
  }))
  mockFeed = {...mockFeed, hasNextPage: true, fetchNextPage}
  render(
    <I18nProvider i18n={i18n}>
      <NewsStories publisherDids={['did:plc:pub']} />
    </I18nProvider>,
  )
  await nextFrame()
  expect(fetchNextPage).not.toHaveBeenCalled()
})

it('does not retry the prefetch after the second page fails', async () => {
  const fetchNextPage = jest.fn()
  mockArticles = Array.from({length: 30}, (_, i) => ({
    item: {uri: `at://did:plc:pub/app.bsky.feed.post/${i}`},
  }))
  mockFeed = {
    ...mockFeed,
    hasNextPage: true,
    isFetchNextPageError: true,
    fetchNextPage,
  }
  renderStories()
  await nextFrame()
  expect(fetchNextPage).not.toHaveBeenCalled()
})

it('stops prefetching after three pages', async () => {
  const fetchNextPage = jest.fn()
  mockArticles = Array.from({length: 30}, (_, i) => ({
    item: {uri: `at://did:plc:pub/app.bsky.feed.post/${i}`},
  }))
  mockFeed = {
    ...mockFeed,
    hasNextPage: true,
    fetchNextPage,
    data: {pages: [{slices: []}, {slices: []}, {slices: []}]},
  }
  renderStories()
  await nextFrame()
  expect(fetchNextPage).not.toHaveBeenCalled()
})

it('shows every story newest first on the News page, without Shorts or prefetch', async () => {
  const fetchNextPage = jest.fn()
  mockArticles = Array.from({length: 30}, (_, i) => ({
    item: {uri: `at://did:plc:pub/app.bsky.feed.post/${i}`},
  }))
  mockFeed = {...mockFeed, hasNextPage: true, fetchNextPage}
  render(
    <I18nProvider i18n={i18n}>
      <NewsStories mode="latest" />
    </I18nProvider>,
  )
  expect(screen.getByTestId('sectionedFrontPage').props.accessibilityHint).toBe(
    'latest',
  )
  expect(screen.queryByTestId('homeShortsRow')).toBeNull()
  await nextFrame()
  expect(fetchNextPage).not.toHaveBeenCalled()
})
