import {useState} from 'react'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {List} from '#/view/com/util/List'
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
 */
export function StoriesScreen() {
  const {t: l} = useLingui()
  const title = l({
    message: 'Stories',
    context: 'news app navigation: the big news stories',
  })
  useSetTitle(title)
  const surfaces = useNewsSurfaces()
  const themeName = useThemeName()
  /* The reader's news languages (EUR-781). */
  const contentLanguages = useNewsLanguages()

  const biggest = useStoriesQuery({sort: 'burst'})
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
      {sort: 'discussed', days: 2},
      ...themes
        .slice(0, themesWanted)
        .map(theme => ({sort: 'burst' as const, theme: theme.slug})),
    ],
  })

  /* A group that fails to load is left out rather than holding up the rest. */
  const settled = (query: {data?: DutchThread[]; isError: boolean}) =>
    query.isError ? [] : query.data
  const {groups, complete} = buildStoryGroups({
    biggest: biggest.data?.pages.flatMap(page => page.threads),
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
  if (biggest.isError && !biggest.data) {
    items.push({type: 'error', key: 'error', error: biggest.error})
  } else if (complete && !biggest.hasNextPage) {
    items.push(
      items.length > 0
        ? {type: 'caughtUp', key: 'caughtUp'}
        : {type: 'empty', key: 'empty'},
    )
  } else {
    items.push({type: 'loading', key: 'loading'})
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
          <StoriesItem item={item} onRetry={() => void biggest.refetch()} />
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
              updatedAt={biggest.dataUpdatedAt || undefined}
            />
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
