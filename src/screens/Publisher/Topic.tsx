import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {atoms as a} from '#/alf'
import {Section} from '#/components/news/section'
import {useThemeName} from '#/features/news/dutch/queries'
import {
  usePublicationStoriesQuery,
  usePublicationWeekQuery,
} from '#/features/publication/queries'
import {
  MIN_SECTION_ITEMS,
  theirLanguageFirst,
} from '#/features/publication/rules'
import {toStoryCardModel} from '#/features/stories/card'
import {renderStorySlot} from '#/features/stories/components/StoryGroup'
import {WireRow} from './components/PublicationParts'
import {Empty, Failed, NotInYourLanguages} from './SeeAll'
import {
  ListLoading,
  type PublicationContext,
  PublicationSubPage,
  ShowMore,
} from './SubPage'

/**
 * One of a publication's topics, “Politics in Stuttgarter Zeitung”: the
 * stories on it they have an article in now, biggest first, then their
 * articles in those stories, newest first.
 *
 * HOOK(topics, EUR-866): articles carry no topic, so an article in no story
 * is on no topic page until they do.
 */
export function PublicationTopicScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherTopic'>) {
  const {t: l} = useLingui()
  const themeName = useThemeName()
  const topic = route.params.topic
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationTopicPage"
      title={publisher => l`${themeName(topic)} in ${publisher.name}`}>
      {publication => <TopicBody publication={publication} topic={topic} />}
    </PublicationSubPage>
  )
}

function TopicBody({
  publication,
  topic,
}: {
  publication: PublicationContext
  topic: string
}) {
  const {t: l} = useLingui()
  const themeName = useThemeName()
  const {publisher, languages, readable} = publication
  const stories = usePublicationStoriesQuery({
    slug: publisher.id,
    sort: 'burst',
    theme: topic,
    lang: languages.join(','),
    limit: 20,
    enabled: readable,
  })
  const week = usePublicationWeekQuery({slug: publisher.id, enabled: readable})
  if (!readable) return <NotInYourLanguages name={publisher.name} />

  const threads = (stories.data?.pages ?? []).flatMap(page => page.threads)
  const cardLanguages = theirLanguageFirst(publisher.language, languages)
  const cards = threads.flatMap(thread => {
    const card = toStoryCardModel(thread, cardLanguages, themeName)
    return card ? [card] : []
  })
  const keys = new Set([
    ...threads.map(thread => thread.key),
    ...(week.data?.threads ?? [])
      .filter(thread => thread.theme === topic)
      .map(thread => thread.key),
  ])
  const articles = (week.data?.articles ?? []).filter(
    article => !!article.thread && keys.has(article.thread.key),
  )

  if (stories.isLoading || week.isLoading) return <ListLoading />
  if (stories.isError && week.isError) {
    return (
      <Failed
        onRetry={() => {
          void stories.refetch()
          void week.refetch()
        }}
      />
    )
  }
  if (cards.length === 0 && articles.length === 0) {
    return (
      <Empty
        text={l`Nothing from ${publisher.name} on ${themeName(topic)} right now.`}
      />
    )
  }
  return (
    <>
      {cards.length > 0 && (
        <View style={[a.gap_xl]}>
          <Section
            testID="publicationTopicStories"
            title={l({message: 'Stories', context: 'publication topic page'})}
            layout={cards.length >= MIN_SECTION_ITEMS ? 'priority' : 'list'}
            items={cards}
            keyExtractor={card => card.key}
            hasPicture={card => !!card.imageUrl}
            renderItem={renderStorySlot}
          />
          <ShowMore
            hasMore={!!stories.hasNextPage}
            loading={stories.isFetchingNextPage}
            onPress={() => void stories.fetchNextPage()}
            label={l`Show more stories`}
          />
        </View>
      )}
      {articles.length > 0 && (
        <Section
          testID="publicationTopicArticles"
          title={l({message: 'Articles', context: 'publication topic page'})}
          description={l`Their articles in these stories this week, newest first.`}
          layout="list"
          items={articles}
          keyExtractor={article => article.uri}
          hasPicture={() => false}
          renderItem={article => <WireRow article={article} />}
        />
      )}
    </>
  )
}
