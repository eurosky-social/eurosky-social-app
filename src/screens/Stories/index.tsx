import {useState} from 'react'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {List} from '#/view/com/util/List'
import {NewsTabs} from '#/screens/News/Tabs'
import {atoms as a} from '#/alf'
import * as Layout from '#/components/Layout'
import {PageHeader} from '#/components/news/PageHeader'
import {SectionColumn, useNewsSurfaces} from '#/components/news/section'
import {useDutchThemesQuery, useThemeName} from '#/features/news/dutch/queries'
import {type DutchThread} from '#/features/news/dutch/types'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {buildStoryGroups} from '#/features/stories/groups'
import {
  useStoriesFirstPageQueries,
  useStoriesQuery,
} from '#/features/stories/queries'
import {readableListStories} from '#/features/stories/readableList'
import {useSlow} from '#/features/stories/slow'
import {newsLanguages} from '#/features/today/personalise'
import {
  StoriesItem,
  type StoriesListItem,
  storyGroupItems,
} from './StoriesItems'

/** Theme groups asked for at a time, as the reader nears the end. */
const THEMES_PER_STEP = 2

/**
 * The Stories tab: the world's big stories, the same for every reader, in
 * named groups that keep going as you scroll. Top stories, Most discussed,
 * one group per theme, then More stories until the service has no more.
 *
 * Only the reader's languages narrow it: a strict filter, so a story they
 * can read nothing of is not shown, and the rest show only what they can
 * read.
 */
export function StoriesScreen() {
  const {t: l} = useLingui()
  const title = l({
    message: 'News',
    context: 'news app navigation: the big news stories',
  })
  useSetTitle(title)
  const surfaces = useNewsSurfaces()
  const themeName = useThemeName()
  /* The reader's news languages (EUR-781). */
  const contentLanguages = useNewsLanguages()
  const languages = newsLanguages(contentLanguages)
  const lang = languages.length ? languages.join(',') : undefined
  const readable = (stories: readonly DutchThread[]) =>
    readableListStories(stories, contentLanguages)

  const biggest = useStoriesQuery({sort: 'burst', lang})
  /*
   * HOOK(onboarding, EUR-782): theme groups are ordered by story count. Put the
   * reader's chosen topics first once they exist; trusted outlets (EUR-783) are
   * not applied yet.
   */
  const themesQuery = useDutchThemesQuery()
  const themes = themesQuery.themes
    .filter(theme => (theme.counts.stories ?? 0) > 0)
    .sort((x, y) => (y.counts.stories ?? 0) - (x.counts.stories ?? 0))
  const [themesWanted, setThemesWanted] = useState(THEMES_PER_STEP)
  const [discussed, ...themePages] = useStoriesFirstPageQueries({
    lists: [
      /*
       * HOOK(social, EUR-762): the service's `discussed` sort, not the reader's
       * network; see the HOOK in screens/TodayScreen.
       */
      {sort: 'discussed', days: 2, lang},
      ...themes
        .slice(0, themesWanted)
        .map(theme => ({sort: 'burst' as const, theme: theme.slug, lang})),
    ],
    /*
     * Top stories loads first, alone: it is the page, and asking the news
     * service for every group with it made it too slow to answer.
     */
    enabled: biggest.isSuccess,
  })

  /* A group that fails to load is left out rather than holding up the rest. */
  const settled = (query: {data?: DutchThread[]; isError: boolean}) =>
    query.isError ? [] : query.data && readable(query.data)
  const {groups, complete} = buildStoryGroups({
    biggest: biggest.data?.pages.flatMap(page => readable(page.threads)),
    discussed: settled(discussed),
    themes: themesQuery.isLoading
      ? undefined
      : themes.map((theme, index) => ({
          slug: theme.slug,
          stories:
            index < themesWanted && themePages[index]
              ? settled(themePages[index])
              : undefined,
        })),
  })

  const items: StoriesListItem[] = storyGroupItems(
    groups,
    contentLanguages,
    themeName,
  )
  /* Groups that failed with nothing to show, and are not being asked again. */
  const failedGroups = [discussed, ...themePages].filter(
    query =>
      !!query &&
      query.isError &&
      !query.data &&
      query.fetchStatus !== 'fetching',
  )
  const loading =
    !(biggest.isError && !biggest.data) && !(complete && !biggest.hasNextPage)
  const slow = useSlow(
    loading &&
      (biggest.isFetching ||
        [discussed, ...themePages].some(query => query?.isFetching)),
  )
  if (biggest.isError && !biggest.data) {
    items.push({type: 'error', key: 'error', error: biggest.error})
  } else if (complete && !biggest.hasNextPage) {
    /*
     * "All caught up" only when every group loaded: when some failed it
     * would hide them, so the end offers to try them again instead.
     */
    items.push(
      failedGroups.length > 0
        ? {type: 'incomplete', key: 'incomplete', error: failedGroups[0]?.error}
        : items.length > 0
          ? {type: 'caughtUp', key: 'caughtUp'}
          : {type: 'empty', key: 'empty'},
    )
  } else {
    items.push({type: 'loading', key: 'loading', slow})
  }

  /* Asks again for what failed: Top stories, or the groups that didn't load. */
  const retry = () => {
    if (biggest.isError) void biggest.refetch()
    for (const query of failedGroups) void query?.refetch()
  }

  const onEndReached = () => {
    if (themesWanted < themes.length) {
      setThemesWanted(wanted => wanted + THEMES_PER_STEP)
    } else if (complete && biggest.hasNextPage && !biggest.isFetchingNextPage) {
      void biggest.fetchNextPage()
    }
  }

  return (
    <Layout.Screen
      testID="storiesScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <List
        data={items}
        keyExtractor={(item: StoriesListItem) => item.key}
        renderItem={({item}: {item: StoriesListItem}) => (
          <StoriesItem item={item} onRetry={retry} />
        )}
        refreshing={biggest.isRefetching && !biggest.isFetchingNextPage}
        onRefresh={() => void biggest.refetch()}
        onEndReached={onEndReached}
        onEndReachedThreshold={2}
        ListHeaderComponent={
          <SectionColumn spaced>
            <PageHeader
              title={title}
              description={l`The biggest stories right now, with the coverage from every publication reporting them, then the most discussed and the news by topic.`}
              updatedAt={biggest.dataUpdatedAt || undefined}>
              <NewsTabs active="stories" />
            </PageHeader>
          </SectionColumn>
        }
        style={[{backgroundColor: surfaces.page}]}
        contentContainerStyle={[a.pb_5xl]}
        desktopFixedHeight
        sideBorders={false}
      />
    </Layout.Screen>
  )
}
