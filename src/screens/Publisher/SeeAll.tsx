import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {type CommonNavigatorParams} from '#/lib/routes/types'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Section} from '#/components/news/section'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {useThemeName} from '#/features/news/dutch/queries'
import {
  usePublicationArticlesQuery,
  usePublicationPeople,
  usePublicationStoriesQuery,
} from '#/features/publication/queries'
import {
  publicationTopics,
  theirLanguageFirst,
} from '#/features/publication/rules'
import {usePublicationVideos} from '#/features/publication/videos'
import {toStoryCardModel} from '#/features/stories/card'
import {renderStorySlot} from '#/features/stories/components/StoryGroup'
import {
  CardRows,
  NoticePanel,
  peopleColumns,
  PersonTile,
  TopicChips,
  WireRow,
} from './components/PublicationParts'
import {isHiddenPerson, videoColumns} from './Publication'
import {
  ListLoading,
  type PublicationContext,
  PublicationSubPage,
  ShowMore,
} from './SubPage'

/** Every article of a publication, newest first, 30 at a time. */
export function PublicationArticlesScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherArticles'>) {
  const {t: l} = useLingui()
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationArticlesPage"
      title={() => l({message: 'All articles', context: 'publication page'})}
      description={publisher =>
        l`Everything Mu News has from ${publisher.name}, newest first.`
      }>
      {publication => <AllArticles publication={publication} />}
    </PublicationSubPage>
  )
}

function AllArticles({publication}: {publication: PublicationContext}) {
  const {t: l} = useLingui()
  const {publisher, readable} = publication
  const query = usePublicationArticlesQuery({
    slug: publisher.id,
    enabled: readable,
  })
  const articles = query.data?.pages.flatMap(page => page.articles) ?? []
  if (!readable) return <NotInYourLanguages name={publisher.name} />
  return (
    <View style={[a.gap_2xl]}>
      <TopicChips
        id={publisher.id}
        name={publisher.name}
        topics={publicationTopics(publisher.themes)}
      />
      {query.isLoading ? (
        <ListLoading />
      ) : query.isError ? (
        <Failed onRetry={() => void query.refetch()} />
      ) : articles.length === 0 ? (
        <Empty text={l`No articles yet.`} />
      ) : (
        <View style={[a.gap_xl]}>
          <Section
            testID="publicationAllArticles"
            layout="list"
            items={articles}
            keyExtractor={article => article.uri}
            hasPicture={() => false}
            renderItem={article => <WireRow article={article} />}
          />
          <ShowMore
            hasMore={!!query.hasNextPage}
            loading={query.isFetchingNextPage}
            onPress={() => void query.fetchNextPage()}
            label={l`Show more articles`}
          />
        </View>
      )}
    </View>
  )
}

/** Every story a publication has an article in now, biggest first. */
export function PublicationStoriesScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherStories'>) {
  const {t: l} = useLingui()
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationStoriesPage"
      title={() => l({message: 'All stories', context: 'publication page'})}
      description={publisher =>
        l`The stories ${publisher.name} has an article in now, biggest first.`
      }>
      {publication => <AllStories publication={publication} />}
    </PublicationSubPage>
  )
}

function AllStories({publication}: {publication: PublicationContext}) {
  const {t: l} = useLingui()
  const themeName = useThemeName()
  const {publisher, languages, readable} = publication
  const query = usePublicationStoriesQuery({
    slug: publisher.id,
    sort: 'burst',
    lang: languages.join(','),
    limit: 24,
    enabled: readable,
  })
  const cardLanguages = theirLanguageFirst(publisher.language, languages)
  const cards = (query.data?.pages ?? [])
    .flatMap(page => page.threads)
    .flatMap(thread => {
      const card = toStoryCardModel(thread, cardLanguages, themeName)
      return card ? [card] : []
    })
  if (!readable) return <NotInYourLanguages name={publisher.name} />
  return query.isLoading ? (
    <ListLoading />
  ) : query.isError ? (
    <Failed onRetry={() => void query.refetch()} />
  ) : cards.length === 0 ? (
    <Empty text={l`No stories right now.`} />
  ) : (
    <View style={[a.gap_xl]}>
      <Section
        testID="publicationAllStories"
        layout="grid"
        items={cards}
        keyExtractor={card => card.key}
        hasPicture={card => !!card.imageUrl}
        renderItem={renderStorySlot}
      />
      <ShowMore
        hasMore={!!query.hasNextPage}
        loading={query.isFetchingNextPage}
        onPress={() => void query.fetchNextPage()}
        label={l`Show more stories`}
      />
    </View>
  )
}

/** A publication's videos, newest first, each opening in Watch. */
export function PublicationVideosScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherVideos'>) {
  const {t: l} = useLingui()
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationVideosPage"
      title={() => l({message: 'All videos', context: 'publication page'})}
      description={publisher =>
        l`${publisher.name}’s videos on Mu Social, newest first.`
      }>
      {publication => <AllVideos publication={publication} />}
    </PublicationSubPage>
  )
}

function AllVideos({publication}: {publication: PublicationContext}) {
  const {t: l} = useLingui()
  const {publisher} = publication
  const videos = usePublicationVideos({did: publisher.did})
  return videos.isLoading ? (
    <ListLoading />
  ) : videos.isError ? (
    <Failed onRetry={videos.refetch} />
  ) : videos.videos.length === 0 ? (
    <Empty text={l`No recent videos.`} />
  ) : (
    <View style={[a.gap_xl]}>
      <CardRows
        testID="publicationAllVideos"
        items={videos.videos}
        keyExtractor={video => video.uri}
        columns={videoColumns}
        renderItem={video => <VideoCard video={video.card} />}
      />
      <ShowMore
        hasMore={videos.hasNextPage}
        loading={videos.isFetchingNextPage}
        onPress={videos.fetchNextPage}
        label={l`Show more videos`}
      />
    </View>
  )
}

/** Everyone the news service files under a publication: its desks and journalists. */
export function PublicationPeopleScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PublisherPeople'>) {
  const {t: l} = useLingui()
  return (
    <PublicationSubPage
      publisherRef={route.params.publisher}
      testID="publicationPeoplePage"
      title={() =>
        l({message: 'Journalists and desks', context: 'publication page'})
      }
      description={publisher =>
        l`The accounts of ${publisher.name}’s desks and journalists on Mu Social.`
      }>
      {publication => <AllPeople publication={publication} />}
    </PublicationSubPage>
  )
}

function AllPeople({publication}: {publication: PublicationContext}) {
  const {t: l} = useLingui()
  const opts = useModerationOpts()
  const {publisher, outlet} = publication
  const people = usePublicationPeople({
    accounts: outlet?.sources?.accounts,
    did: publisher.did,
  })
  const shown = opts
    ? people.people.filter(person => !isHiddenPerson(person, opts))
    : []
  return !outlet || people.isPending || !opts ? (
    <ListLoading />
  ) : people.isError && shown.length === 0 ? (
    <Failed onRetry={people.refetch} />
  ) : shown.length === 0 ? (
    <Empty text={l`Mu News doesn’t know any of their journalists yet.`} />
  ) : (
    <CardRows
      testID="publicationAllPeople"
      items={shown}
      keyExtractor={person => person.did}
      columns={peopleColumns}
      renderItem={person => (
        <PersonTile profile={person} moderationOpts={opts} />
      )}
    />
  )
}

/** A list with nothing in it. */
export function Empty({text}: {text: string}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.text_md,
        a.py_2xl,
        a.text_center,
        t.atoms.text_contrast_medium,
      ]}>
      {text}
    </Text>
  )
}

/** A list that didn't load. */
export function Failed({onRetry}: {onRetry: () => void}) {
  const {t: l} = useLingui()
  return (
    <NoticePanel
      title={l`This didn’t load`}
      body={l`The news service didn’t answer in time.`}>
      <RetryButton onPress={onRetry} />
    </NoticePanel>
  )
}

function RetryButton({onPress}: {onPress: () => void}) {
  const {t: l} = useLingui()
  return (
    <Button
      label={l`Try again`}
      color="secondary"
      size="small"
      onPress={onPress}>
      <ButtonText>
        <Trans>Try again</Trans>
      </ButtonText>
    </Button>
  )
}

/**
 * A sub-page of a title in a language the reader doesn't read: its page
 * offers to add the language, so this only says why there is nothing here.
 */
export function NotInYourLanguages({name}: {name: string}) {
  const {t: l} = useLingui()
  return (
    <Empty
      text={l`${name} writes in a language that isn’t one of your news languages. Its page offers to add it.`}
    />
  )
}
