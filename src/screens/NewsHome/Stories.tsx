import {useEffect, useState} from 'react'
import {type LayoutChangeEvent, useWindowDimensions, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useInfiniteScroll} from '#/lib/hooks/useInfiniteScroll'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePostFeedQuery} from '#/state/queries/post-feed'
import {atoms as a} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {
  PAGE_CONTENT_WIDTH,
  SectionColumn,
  useSectionPagePadding,
} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {articleModeration} from '#/features/articles/moderation'
import {FrontPageSkeleton} from '#/features/newsCards/FrontPage'
import {CELL_PADDING} from '#/features/newsCards/FrontPage/BoxGrid'
import {SectionedFrontPage} from '#/features/newsCards/FrontPage/SectionedFrontPage'
import {FrontPageWidth} from '#/features/newsCards/FrontPage/useFrontPageColumns'
import {SECTION_WINDOW} from '#/features/newsCards/sections'
import {useExcludedPublications} from '#/features/newsPreferences/excluded'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {usePageGeometry} from '#/features/product/layout/usePageGeometry'
import {
  articlesFromPublisherFeed,
  isReadableArticle,
} from '#/features/publishers/articles'
import {publisherFeedDescriptor} from '#/features/publishers/feedDescriptor'
import {HomeShortsRow} from './ShortsRow'

/** Pages fetched up front at most, even if they hold few article posts. */
const MAX_PREFETCH_PAGES = 3

/** Same public reader surface with or without a session; existing sign-in controls stay in the shell. */
export function NewsStories({
  publisherDids,
  header,
  mode = publisherDids ? 'following' : 'discover',
}: {
  publisherDids?: readonly string[]
  /** The page's name and what it holds, for the shared news page header. */
  header?: {title: string; description?: string}
  /** Discover (recommendations), Following, or the all-news Latest page. */
  mode?: 'discover' | 'following' | 'latest'
}) {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const languages = useNewsLanguages()
  /*
   * Publications unticked in Mu Social stay off Latest (Barry, 2026-12-16),
   * but not off Following: following one is a choice made here.
   */
  const unticked = useExcludedPublications()
  const excluded = mode === 'following' ? new Set<string>() : unticked
  const feed = usePostFeedQuery(
    publisherFeedDescriptor('articles', publisherDids),
  )
  const {sentinel, ...scroll} = useInfiniteScroll(feed)
  /*
   * Not tied to registry updates: a feed's sources are in the registry it was
   * asked from, and rebuilding the stories would re-render every card.
   * Languages are a filter: posts the reader can't read are left out.
   */
  const articles = articlesFromPublisherFeed(
    feed.data?.pages.flatMap(page => page.slices) ?? [],
  ).filter(
    article =>
      !articleModeration(article, opts).filter &&
      (excluded.size === 0 || !excluded.has(article.item.post.author.did)) &&
      isReadableArticle(article, languages),
  )
  /*
   * Discover builds its sections from the first 60 stories, so ask for the
   * second page straight away instead of waiting for the reader to scroll.
   */
  const wantsWindow =
    mode === 'discover' &&
    !feed.isPending &&
    !feed.isError &&
    !feed.isFetchNextPageError &&
    articles.length < SECTION_WINDOW &&
    (feed.data?.pages.length ?? 0) < MAX_PREFETCH_PAGES &&
    !!feed.hasNextPage &&
    !feed.isFetchingNextPage
  const {fetchNextPage} = feed
  /*
   * The next page is usually in the feed's queues already and arrives at
   * once. So ask for it in the next frame, or the first stories would wait to
   * be painted with it; and watch the page count, as it can arrive before
   * this ever renders as fetching.
   */
  const pageCount = feed.data?.pages.length ?? 0
  useEffect(() => {
    if (!wantsWindow) return
    const frame = requestAnimationFrame(() => void fetchNextPage())
    return () => cancelAnimationFrame(frame)
  }, [wantsWindow, fetchNextPage, pageCount])
  return (
    <Layout.Content
      webPageScroll
      {...scroll}
      contentContainerStyle={[a.pb_4xl]}>
      {header && (
        <SectionColumn spaced>
          <PageHeader
            title={header.title}
            description={header.description}
            updatedAt={feed.dataUpdatedAt || undefined}
          />
        </SectionColumn>
      )}
      <SectionColumn>
        <FrontPageColumn>
          {feed.isPending ? (
            <FrontPageSkeleton />
          ) : (
            <SectionedFrontPage
              articles={articles}
              mode={mode}
              shorts={
                mode === 'discover' ? (
                  <HomeShortsRow heading={false} />
                ) : undefined
              }
              complete={feed.hasNextPage === false}
            />
          )}
          {feed.isError ? (
            <Status>
              <Text>
                <Trans>Couldn’t load stories.</Trans>
              </Text>
              <Button
                label={l`Try again`}
                color="secondary"
                size="small"
                onPress={() =>
                  void (feed.isFetchNextPageError
                    ? feed.fetchNextPage()
                    : feed.refetch())
                }>
                <ButtonText>
                  <Trans>Try again</Trans>
                </ButtonText>
              </Button>
            </Status>
          ) : !feed.isPending && !articles.length ? (
            <Status>
              <Text>
                <Trans>No stories yet.</Trans>
              </Text>
            </Status>
          ) : null}
          {feed.isFetchingNextPage && (
            <Status>
              <Loader size="lg" />
            </Status>
          )}
        </FrontPageColumn>
      </SectionColumn>
      {sentinel}
    </Layout.Content>
  )
}

/**
 * The front page in the page column, reaching out by its cells' padding so
 * the stories line up with the page header. Its columns follow this width.
 */
function FrontPageColumn({children}: {children: React.ReactNode}) {
  const window = useWindowDimensions()
  const geometry = usePageGeometry()
  const pagePadding = useSectionPagePadding()
  /* Never past the window's edge on phones, where the padding is smaller. */
  const bleed = Math.min(CELL_PADDING, pagePadding)
  const [width, setWidth] = useState(
    Math.min(
      Math.min(geometry.width, window.width) - 2 * pagePadding,
      PAGE_CONTENT_WIDTH,
    ) +
      2 * bleed,
  )
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => {
        const next = Math.round(e.nativeEvent.layout.width)
        if (next > 0 && next !== width) setWidth(next)
      }}
      style={{marginHorizontal: -bleed}}>
      <FrontPageWidth value={width}>{children}</FrontPageWidth>
    </View>
  )
}
function Status({children}: {children: React.ReactNode}) {
  return <View style={[a.p_lg, a.align_center, a.gap_md]}>{children}</View>
}
