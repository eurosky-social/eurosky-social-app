import {View} from 'react-native'
import {moderateProfile, type ModerationOpts} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a, useBreakpoints} from '#/alf'
import {ButtonText} from '#/components/Button'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {LinkCard} from '#/components/news/LinkCard'
import {PageHeader} from '#/components/news/PageHeader'
import {Section, SectionStack, useNewsSurfaces} from '#/components/news/section'
import {type LinkCardData} from '#/components/news/types'
import {VideoCard} from '#/components/news/VideoCard'
import {useThemeName} from '#/features/news/dutch/queries'
import {type DutchOutletDetail} from '#/features/news/dutch/types'
import {useExcludedPublications} from '#/features/newsPreferences/excluded'
import {
  useKeptWeeklyCount,
  usePublicationPeople,
  usePublicationStoriesQuery,
  usePublicationWeekQuery,
} from '#/features/publication/queries'
import {
  MIN_SECTION_ITEMS,
  moreLikeThem,
  onlyHere,
  type OnlyHereItem,
  onlyHereKey,
  planPublicationPage,
  publicationTopics,
  SECTION_LIMITS,
  theirLanguageFirst,
  weeklyArticles,
} from '#/features/publication/rules'
import {
  publicationHref,
  useAddNewsLanguage,
  usePublication,
} from '#/features/publication/usePublication'
import {usePublicationVideos} from '#/features/publication/videos'
import {publicationKind} from '#/features/publishers/publications'
import {
  type Publisher,
  usePublisherRegistry,
} from '#/features/publishers/registry'
import {toLinkCardData, toStoryCardModel} from '#/features/stories/card'
import {renderStorySlot} from '#/features/stories/components/StoryGroup'
import {isReadable} from '#/features/stories/language'
import {storyHref} from '#/features/stories/links'
import {type app} from '#/lexicons'
import {PublisherCover, usePublicationProfiles} from './components/covers'
import {PublicationActions} from './components/PublicationActions'
import {PublicationHeader} from './components/PublicationHeader'
import {
  CardRows,
  LanguageOfferPanel,
  NoticePanel,
  PageBlock,
  peopleColumns,
  PersonTile,
  SectionsFailed,
  TopicChips,
  WireRow,
} from './components/PublicationParts'

type Profile = app.bsky.actor.defs.ProfileViewDetailed

/**
 * A publication's page in Mu News (EUR-857): get to know it, then keep up
 * with it. The shared page header with their cover, facts, actions and a row
 * of their topics, then one page of sections that ends: Covering now, Only
 * here, Latest, Most discussed, Video, Journalists and desks, More like them
 * and a closing panel. Each article shows once, and a section with fewer
 * than three items is left out (`#/features/publication/rules`).
 */
export function PublicationScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'Publisher'>) {
  const {t: l} = useLingui()
  const ref = route.params?.publisher
  const publication = usePublication(ref)
  const {publisher} = publication
  useSetTitle(publisher?.name ?? l`Publication`)
  return (
    <PublicationFrame testID="publicationPage">
      {publisher ? (
        <PublicationPage
          key={publisher.did}
          publisher={publisher}
          publication={publication}
        />
      ) : publication.pending ? (
        <PageLoading />
      ) : (
        <PublicationNotFound />
      )}
    </PublicationFrame>
  )
}

/** A publication page's frame: the news page background and the shared container. */
export function PublicationFrame({
  children,
  testID,
}: {
  children: React.ReactNode
  testID: string
}) {
  const surfaces = useNewsSurfaces()
  return (
    <Layout.Screen
      testID="publisherScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <SectionStack testID={testID}>{children}</SectionStack>
      </Layout.Content>
    </Layout.Screen>
  )
}

/** While the registry's first read is still on its way. */
export function PageLoading() {
  return (
    <View style={[a.py_5xl, a.align_center]}>
      <Loader size="xl" />
    </View>
  )
}

/** A slug or DID no publication has. */
export function PublicationNotFound() {
  const {t: l} = useLingui()
  return (
    <>
      <PageHeader
        back={{
          to: '/publications',
          label: l`Back to Publications`,
          text: l({message: 'Publications', context: 'news app navigation'}),
        }}
        title={l`Publication not found`}
        description={l`It may have moved, or Mu News may not read it yet.`}
      />
      <View style={[a.flex_row]}>
        <Link
          to="/publications/all"
          label={l`See all publications`}
          color="secondary"
          size="large">
          <ButtonText>
            <Trans>See all publications</Trans>
          </ButtonText>
        </Link>
      </View>
    </>
  )
}

function PublicationPage({
  publisher,
  publication,
}: {
  publisher: Publisher
  publication: ReturnType<typeof usePublication>
}) {
  const opts = useModerationOpts()
  const {gtMobile} = useBreakpoints()
  const addLanguage = useAddNewsLanguage()
  const {outlet, profile, languages, readable, hidden} = publication
  const week = usePublicationWeekQuery({slug: publisher.id, enabled: readable})
  const counted = week.data
    ? weeklyArticles({
        articles: week.data.articles,
        complete: week.data.articlesComplete,
        now: week.data.readAt,
      })
    : undefined
  const weekly = useKeptWeeklyCount(publisher.id, counted)
  const topics = publicationTopics(publisher.themes)

  return (
    <>
      <PublicationHeader
        publisher={publisher}
        profile={profile}
        moderationOpts={opts}
        domain={outlet?.domains?.[0]}
        weekly={readable ? weekly : undefined}
        readable={readable}
        hidden={hidden.hidden}
        canHide={hidden.canHide}
        onHide={hidden.set}>
        {readable && topics.length > 0 && (
          <View style={[a.pt_sm]}>
            <TopicChips
              id={publisher.id}
              name={publisher.name}
              topics={topics}
              max={gtMobile ? 12 : 6}
            />
          </View>
        )}
      </PublicationHeader>
      {!readable && publisher.language ? (
        <>
          <LanguageOfferPanel
            name={publisher.name}
            language={publisher.language}
            onAdd={() => addLanguage(publisher.language!)}
          />
          <MoreLikeThem publisher={publisher} languages={languages} />
        </>
      ) : (
        <PublicationSections
          publisher={publisher}
          profile={profile}
          opts={opts}
          outlet={outlet}
          languages={languages}
          week={week}
          hidden={hidden}
        />
      )}
    </>
  )
}

function PublicationSections({
  publisher,
  profile,
  opts,
  outlet,
  languages,
  week,
  hidden,
}: {
  publisher: Publisher
  profile?: Profile
  opts?: ModerationOpts
  outlet?: DutchOutletDetail
  languages: string[]
  week: ReturnType<typeof usePublicationWeekQuery>
  hidden: ReturnType<typeof usePublication>['hidden']
}) {
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const themeName = useThemeName()
  const lang = languages.join(',')
  const covering = usePublicationStoriesQuery({
    slug: publisher.id,
    sort: 'burst',
    days: 2,
    minOutlets: 2,
    lang,
    limit: 20,
  })
  const discussed = usePublicationStoriesQuery({
    slug: publisher.id,
    sort: 'discussed',
    days: 7,
    lang,
    limit: 20,
  })
  const videos = usePublicationVideos({did: publisher.did})
  const people = usePublicationPeople({
    accounts: outlet?.sources?.accounts,
    did: publisher.did,
    max: SECTION_LIMITS.people,
  })

  /* Their headline on each card, where the reader reads their language. */
  const cardLanguages = theirLanguageFirst(publisher.language, languages)
  const cards = (query: typeof covering) =>
    (query.data?.pages[0]?.threads ?? []).flatMap(thread => {
      const card = toStoryCardModel(thread, cardLanguages, themeName)
      return card ? [card] : []
    })
  /*
   * Each article shows once, in the first section it fits, so a section
   * waits for the ones above it rather than showing an article that then
   * moves up.
   */
  const coveringSettled = !covering.isLoading
  const weekSettled = !week.isLoading
  const plan = planPublicationPage({
    coveringNow: cards(covering),
    onlyHere:
      week.data && coveringSettled
        ? onlyHere({
            articles: week.data.articles,
            threads: week.data.threads,
            threadsComplete: week.data.threadsComplete,
            now: week.data.readAt,
          })
        : [],
    latest: coveringSettled ? (week.data?.articles ?? []) : [],
    mostDiscussed: coveringSettled && weekSettled ? cards(discussed) : [],
  })
  const failed = [covering, discussed, week].filter(query => query.isError)
  /* Everything below Latest waits too, so nothing jumps down the page. */
  const loading = covering.isLoading || week.isLoading
  /* Two to a row on phones, so fewer of them before See all. */
  const peopleMax = gtMobile ? SECTION_LIMITS.people : 6
  const peopleShown = opts
    ? people.people
        .filter(person => !isHiddenPerson(person, opts))
        .slice(0, peopleMax)
    : []

  return (
    <>
      {plan.coveringNow.length > 0 && (
        <Section
          testID="publicationCoveringNow"
          title={l({
            message: 'Covering now',
            context: 'publication page: stories it and others cover',
          })}
          layout="priority"
          items={plan.coveringNow}
          keyExtractor={card => card.key}
          hasPicture={card => !!card.imageUrl}
          renderItem={renderStorySlot}
          actions={[
            {
              text: l({message: 'All stories', context: 'publication page'}),
              label: l`All stories from ${publisher.name}`,
              to: publicationHref(publisher.id, 'stories'),
            },
          ]}
        />
      )}
      {plan.onlyHere.length > 0 && (
        <Section
          testID="publicationOnlyHere"
          title={l({
            message: 'Only here',
            context: 'publication page: stories no one else covers',
          })}
          description={l`From the last week, covered by no other publication.`}
          layout={gtMobile ? 'grid' : 'list'}
          items={plan.onlyHere}
          keyExtractor={onlyHereKey}
          hasPicture={item => !!onlyHereCard(item).imageUrl}
          renderItem={(item, slot) => (
            <LinkCard
              article={onlyHereCard(item)}
              size={slot.size}
              source={false}
            />
          )}
        />
      )}
      {loading ? (
        <View style={[a.py_2xl, a.align_center]}>
          <Loader size="lg" />
        </View>
      ) : week.data && week.data.articles.length === 0 ? (
        <NoticePanel
          testID="publicationNoArticles"
          title={l`No articles from ${publisher.name} yet`}
          body={l`Mu News doesn’t read their website yet, so their stories and articles can’t show here.`}
        />
      ) : (
        plan.latest.length > 0 && (
          <Section
            testID="publicationLatest"
            title={l({message: 'Latest', context: 'publication page'})}
            layout="list"
            items={plan.latest}
            keyExtractor={article => article.uri}
            hasPicture={() => false}
            renderItem={article => <WireRow article={article} />}
            actions={[
              {
                text: l({
                  message: 'All articles',
                  context: 'publication page',
                }),
                label: l`All articles from ${publisher.name}`,
                to: publicationHref(publisher.id, 'articles'),
              },
            ]}
          />
        )
      )}
      {plan.mostDiscussed.length > 0 && (
        <Section
          testID="publicationMostDiscussed"
          title={l({
            message: 'Most discussed',
            context: 'publication page: its stories with the most posts',
          })}
          layout="ranked"
          items={plan.mostDiscussed}
          keyExtractor={card => card.key}
          hasPicture={card => !!card.imageUrl}
          renderItem={renderStorySlot}
        />
      )}
      {!loading && videos.videos.length >= MIN_SECTION_ITEMS && (
        <PageBlock
          testID="publicationVideos"
          title={l({message: 'Video', context: 'publication page'})}
          action={{
            text: l({message: 'All videos', context: 'publication page'}),
            label: l`All videos from ${publisher.name}`,
            to: publicationHref(publisher.id, 'videos'),
          }}>
          <CardRows
            items={videos.videos.slice(0, SECTION_LIMITS.videos)}
            keyExtractor={video => video.uri}
            columns={videoColumns}
            renderItem={video => <VideoCard video={video.card} />}
          />
        </PageBlock>
      )}
      {!loading && opts && peopleShown.length >= MIN_SECTION_ITEMS && (
        <PageBlock
          testID="publicationPeople"
          title={l({
            message: 'Journalists and desks',
            context: 'publication page',
          })}
          action={
            people.total > peopleShown.length
              ? {
                  text: l({message: 'See all', context: 'publication page'}),
                  label: l`All journalists and desks of ${publisher.name}`,
                  to: publicationHref(publisher.id, 'people'),
                }
              : undefined
          }>
          <CardRows
            items={peopleShown}
            keyExtractor={person => person.did}
            columns={peopleColumns}
            renderItem={person => (
              <PersonTile profile={person} moderationOpts={opts} />
            )}
          />
        </PageBlock>
      )}
      {!loading && <MoreLikeThem publisher={publisher} languages={languages} />}
      {failed.length > 0 && (
        <SectionsFailed
          onRetry={() => failed.forEach(query => void query.refetch())}
        />
      )}
      {!loading && (
        <NoticePanel
          testID="publicationEnd"
          title={l`That’s everything from ${publisher.name} for now`}>
          <PublicationActions
            id={publisher.id}
            name={publisher.name}
            profile={profile}
            moderationOpts={opts}
            hidden={hidden.hidden}
            canHide={hidden.canHide}
            onHide={hidden.set}
            more={false}
          />
        </NoticePanel>
      )}
    </>
  )
}

/** Four videos to a row on wide pages, two otherwise: most are upright. */
export function videoColumns(width: number) {
  return width >= 900 ? 4 : 2
}

/** Blocked either way, or hidden by the reader's moderation settings. */
export function isHiddenPerson(person: Profile, opts: ModerationOpts) {
  return (
    !!person.viewer?.blocking ||
    !!person.viewer?.blockedBy ||
    moderateProfile(person, opts).ui('profileList').filter
  )
}

/**
 * An Only here card: a story of theirs alone opens its story page, under
 * their newest headline in it; a single article opens the article. On their
 * own page the byline is only the time: the name and language go without
 * saying.
 */
export function onlyHereCard(item: OnlyHereItem): LinkCardData {
  if (item.type === 'article') {
    return {...toLinkCardData(item.article), outlet: null, lang: null}
  }
  const [newest] = item.articles
  return {
    uri: `story-${item.key}`,
    href: storyHref(item.key),
    title: newest.title || newest.uri,
    summary: newest.summary,
    imageUrl:
      item.articles.find(article => !!article.imageUrl)?.imageUrl ?? null,
    outlet: null,
    lang: null,
    publishedAt: newest.publishedAt,
  }
}

/**
 * Publications like this one (`moreLikeThem`), leaving out the ones the
 * reader follows or hid and any their moderation hides: five medium covers
 * in one row.
 */
export function MoreLikeThem({
  publisher,
  languages,
}: {
  publisher: Publisher
  languages: readonly string[]
}) {
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const registry = usePublisherRegistry()
  const excluded = useExcludedPublications()
  const candidates = moreLikeThem({
    publication: publisher,
    publishers: registry.publishers,
    readable: language => !language || isReadable(language, languages),
    kindOf: publicationKind,
  })
    .filter(other => !excluded.has(other.did))
    .slice(0, 15)
  const {opts, profileByDid, visible, followed, isPending} =
    usePublicationProfiles(candidates, [candidates.map(other => other.did)])
  const shown = visible
    .filter(other => !followed.has(other.did))
    .slice(0, SECTION_LIMITS.moreLikeThem)
  if (isPending || shown.length < MIN_SECTION_ITEMS) return null
  return (
    <Section
      testID="publicationMoreLikeThem"
      title={l({message: 'More like them', context: 'publication page'})}
      layout="coverRow"
      coverSize="medium"
      maxRows={gtMobile ? 1 : 2}
      items={shown}
      keyExtractor={other => other.id}
      hasPicture={() => true}
      renderItem={other => (
        <PublisherCover
          publisher={other}
          size="medium"
          profile={profileByDid.get(other.did)}
          opts={opts}
        />
      )}
    />
  )
}
