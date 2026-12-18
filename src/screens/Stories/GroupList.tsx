import {ActivityIndicator, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {List} from '#/view/com/util/List'
import {atoms as a, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {PageHeader} from '#/components/news/PageHeader'
import {
  Section,
  SectionColumn,
  useNewsSurfaces,
} from '#/components/news/section'
import {useThemeName} from '#/features/news/dutch/queries'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {
  StoriesCaughtUp,
  StoriesEmpty,
  StoriesError,
} from '#/features/stories/components/StoriesMessage'
import {
  renderStorySlot,
  useStoryGroupTitle,
} from '#/features/stories/components/StoryGroup'
import {GROUP_SIZE, type StoryGroupId} from '#/features/stories/groups'
import {
  type StoriesQueryParams,
  useStoriesQuery,
} from '#/features/stories/queries'
import {readableListStories} from '#/features/stories/readableList'
import {newsLanguages} from '#/features/today/personalise'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'StoriesGroup'>

/** The group a list address names: `biggest`, `discussed`, or a theme slug. */
function groupFromParam(group: string): {
  id: StoryGroupId
  query: StoriesQueryParams
} {
  if (group === 'biggest')
    return {id: {kind: 'biggest'}, query: {sort: 'burst'}}
  if (group === 'discussed')
    return {id: {kind: 'discussed'}, query: {sort: 'discussed', days: 2}}
  return {
    id: {kind: 'theme', slug: group},
    query: {sort: 'burst', theme: group},
  }
}

type Item =
  | {type: 'lead'; key: string; cards: StoryCardModel[]}
  | {type: 'rows'; key: string; cards: StoryCardModel[]}
  | {type: 'loading'; key: string}
  | {type: 'caughtUp'; key: string}
  | {type: 'empty'; key: string}
  | {type: 'error'; key: string; error: unknown}

/**
 * One group of the Stories tab as its own full list ("More →"): its first
 * ten laid out as on the tab, then every further story as a row, in the
 * service's order.
 */
export function StoriesGroupScreen({route}: Props) {
  const {id, query} = groupFromParam(route.params.group)
  const {t: l} = useLingui()
  const title = useStoryGroupTitle()(id)
  useSetTitle(title)
  const surfaces = useNewsSurfaces()
  const themeName = useThemeName()
  const contentLanguages = useNewsLanguages()
  /* Languages are a strict filter, as on the Stories tab. */
  const languages = newsLanguages(contentLanguages)
  const stories = useStoriesQuery({
    ...query,
    lang: languages.length ? languages.join(',') : undefined,
  })

  const seen = new Set<string>()
  const cards = readableListStories(
    stories.data?.pages.flatMap(page => page.threads) ?? [],
    contentLanguages,
  )
    .filter(story => !seen.has(story.key) && !!seen.add(story.key))
    .map(story => toStoryCardModel(story, contentLanguages, themeName))
    .filter((card): card is StoryCardModel => !!card)

  const items: Item[] = []
  if (cards.length > 0) {
    items.push({type: 'lead', key: 'lead', cards: cards.slice(0, GROUP_SIZE)})
    /* Later stories as list rows, a panel per batch so loading more never reflows earlier ones. */
    for (let i = GROUP_SIZE; i < cards.length; i += GROUP_SIZE) {
      items.push({
        type: 'rows',
        key: cards[i].key,
        cards: cards.slice(i, i + GROUP_SIZE),
      })
    }
  }
  if (stories.isError && !stories.data) {
    items.push({type: 'error', key: 'error', error: stories.error})
  } else if (stories.isLoading || stories.hasNextPage) {
    items.push({type: 'loading', key: 'loading'})
  } else {
    items.push(
      cards.length > 0
        ? {type: 'caughtUp', key: 'caughtUp'}
        : {type: 'empty', key: 'empty'},
    )
  }

  return (
    <Layout.Screen
      testID="storiesGroupScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <List
        ListHeaderComponent={
          <SectionColumn spaced>
            <PageHeader
              back={{
                to: '/news',
                label: l`Back to News`,
                text: l({
                  message: 'News',
                  context: 'news app navigation: the big news stories',
                }),
              }}
              title={title}
            />
          </SectionColumn>
        }
        data={items}
        keyExtractor={(item: Item) => item.key}
        renderItem={({item}: {item: Item}) => (
          <SectionColumn spaced={item.type === 'lead'}>
            <GroupListItem item={item} onRetry={() => void stories.refetch()} />
          </SectionColumn>
        )}
        refreshing={stories.isRefetching && !stories.isFetchingNextPage}
        onRefresh={() => void stories.refetch()}
        onEndReached={() => {
          if (stories.hasNextPage && !stories.isFetchingNextPage) {
            void stories.fetchNextPage()
          }
        }}
        onEndReachedThreshold={2}
        style={[{backgroundColor: surfaces.page}]}
        contentContainerStyle={[a.pb_5xl]}
        desktopFixedHeight
        sideBorders={false}
      />
    </Layout.Screen>
  )
}

function GroupListItem({item, onRetry}: {item: Item; onRetry: () => void}) {
  const t = useTheme()
  switch (item.type) {
    case 'lead':
      return (
        <Section
          layout="priority"
          items={item.cards}
          keyExtractor={card => card.key}
          hasPicture={card => !!card.imageUrl}
          renderItem={renderStorySlot}
        />
      )
    case 'rows':
      return (
        <View style={[a.pb_lg]}>
          <Section
            layout="list"
            items={item.cards}
            keyExtractor={card => card.key}
            hasPicture={card => !!card.imageUrl}
            renderItem={renderStorySlot}
          />
        </View>
      )
    case 'loading':
      return (
        <View style={[a.py_2xl, a.align_center]}>
          <ActivityIndicator color={t.atoms.text_contrast_medium.color} />
        </View>
      )
    case 'caughtUp':
      return <StoriesCaughtUp />
    case 'empty':
      return <StoriesEmpty />
    case 'error':
      return <StoriesError error={item.error} onRetry={onRetry} />
  }
}
