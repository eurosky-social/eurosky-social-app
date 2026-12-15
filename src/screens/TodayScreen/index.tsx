import {useCallback, useEffect, useRef, useState} from 'react'
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  useWindowDimensions,
  View,
} from 'react-native'
import {useLingui} from '@lingui/react/macro'
import {useFocusEffect} from '@react-navigation/native'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {deviceLocales} from '#/locale/deviceLocales'
import {useLanguagePrefs} from '#/state/preferences/languages'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePostFeedQuery} from '#/state/queries/post-feed'
import {useProfileQuery} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {usePublicationProfiles} from '#/screens/Publisher/components/covers'
import {atoms as a, useTheme} from '#/alf'
import {useDialogControl} from '#/components/Dialog'
import * as Layout from '#/components/Layout'
import {
  Section,
  SectionColumn,
  SectionHeading,
  type Slot,
  useNewsSurfaces,
} from '#/components/news/section'
import {type VideoCardData} from '#/components/news/types'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {articleModeration} from '#/features/articles/moderation'
import {
  useDutchOutletsQuery,
  useDutchThemesQuery,
  useThemeName,
} from '#/features/news/dutch/queries'
import {useNewsPreferences} from '#/features/newsPreferences'
import {PreferencesSheet} from '#/features/newsPreferences/components/PreferencesSheet'
import {usePlaceNames} from '#/features/newsPreferences/names'
import {articlesFromPublisherFeed} from '#/features/publishers/articles'
import {publisherFeedDescriptor} from '#/features/publishers/feedDescriptor'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {StoriesError} from '#/features/stories/components/StoriesMessage'
import {regionName} from '#/features/stories/components/StoryStats'
import {toVideoCardData} from '#/features/stories/conversation'
import {AudioCard} from '#/features/today/components/AudioCard'
import {SportResults} from '#/features/today/components/SportResults'
import {TodayEnd} from '#/features/today/components/TodayEnd'
import {TodayReveal} from '#/features/today/components/TodayReveal'
import {TodayStorySlot} from '#/features/today/components/TodayStorySlot'
import {TodayWelcome} from '#/features/today/components/TodayWelcome'
import {WeatherCard} from '#/features/today/components/WeatherCard'
import {editionAt, firstName} from '#/features/today/edition'
import {
  countryCode,
  knownOutlets,
  knownTopics,
  newsLanguages,
} from '#/features/today/personalise'
import {
  countriesOfPlaces,
  planTodayEdition,
  TODAY_TOPIC_COUNT,
  TODAY_TOPIC_MAX,
  type TodaySectionId,
} from '#/features/today/plan'
import {
  type TodayListParams,
  useTodayStoryLists,
} from '#/features/today/queries'
import {clearReveal, revealPending} from '#/features/today/reveal'
import {
  SAMPLE_DISCUSSING,
  SAMPLE_DISCUSSING_POSITIONS,
  SAMPLE_EPISODES,
  SAMPLE_RESULTS,
  sampleWeatherFor,
  SHOW_TODAY_SAMPLES,
} from '#/features/today/sample'

/*
 * HOOK(onboarding, EUR-777): the reader's country comes from onboarding; this
 * is only for readers who have not said. Weather still needs a city.
 */
/** The reader's country until they say. */
const DEFAULT_COUNTRY = 'de'

/** Listen (podcasts) is hidden until there is real podcast data. */
const SHOW_LISTEN = false
/** Today is one column, narrower than Stories, for calm. */
const TODAY_MAX_WIDTH = 1180
/*
 * HOOK(onboarding, EUR-784): "Stories you follow" is hidden until the reader
 * can follow stories (picked in onboarding EUR-784, managed in Following
 * EUR-763). planTodayEdition still takes a `followed` list for it.
 */

/**
 * Today: what matters today, for you, in one place you can finish. A
 * morning or evening edition of sections in a fixed order, roomy on
 * purpose, ending with "You're up to date".
 */
export function TodayScreen() {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  useSetTitle(l({message: 'Today', context: 'news app navigation'}))
  const surfaces = useNewsSurfaces()
  const window = useWindowDimensions()
  const [pageWidth, setPageWidth] = useState(window.width)
  const {preferences, update} = useNewsPreferences()
  const onboarded = !!preferences.onboarded
  const country = countryCode(preferences.home) ?? DEFAULT_COUNTRY
  const [now] = useState(() => new Date())
  const edition = editionAt(now)
  /*
   * News languages are the reader's own once they have chosen some in
   * onboarding; until then, Bluesky's content-language setting.
   */
  const {contentLanguages: blueskyLanguages} = useLanguagePrefs()
  const ownLanguages = onboarded && preferences.languages.length > 0
  const contentLanguages = ownLanguages
    ? preferences.languages
    : blueskyLanguages
  const themeName = useThemeName()
  const {placeName} = usePlaceNames()
  const preferencesControl = useDialogControl()
  const openPreferences = () => preferencesControl.open()

  /*
   * The welcome shows on the first visit after onboarding and goes once the
   * reader leaves Today.
   */
  const firstVisit = onboarded && preferences.welcomed === false
  /* The ready curtain and confetti: only straight after setup, never on load. */
  const [reveal] = useState(revealPending)
  useEffect(() => clearReveal(), [])
  const leave = useRef<() => void>(() => {})
  useEffect(() => {
    leave.current = () => {
      if (firstVisit) update({welcomed: true})
    }
  })
  useFocusEffect(
    useCallback(() => {
      return () => leave.current()
    }, []),
  )

  /* Publications the reader follows lead in every section. */
  const registry = usePublisherRegistry()
  const {followed} = usePublicationProfiles(
    registry.publishers,
    registry.pending ? [] : publisherProfileBatches(registry),
  )
  /*
   * By DID, and only outlets the news service reads: one it does not know
   * fails the whole request (EUR-806).
   */
  const outletsQuery = useDutchOutletsQuery()
  const followedDids = knownOutlets(
    registry.publishers.filter(p => followed.has(p.did)).map(p => p.did),
    outletsQuery.outlets?.map(outlet => outlet.did),
  )
  const boost = followedDids.length ? followedDids.join(',') : undefined
  const languages = ownLanguages ? newsLanguages(preferences.languages) : []
  const lang = languages.length ? languages.join(',') : undefined

  const {currentAccount} = useSession()
  const profile = useProfileQuery({did: currentAccount?.did})
  /*
   * The name from “What should we call you?”, or the first word of the
   * Bluesky display name until the reader gives one. Empty means no name.
   */
  const name =
    preferences.name !== undefined
      ? preferences.name.trim() || undefined
      : firstName(profile.data?.displayName)

  /*
   * Topic sections are the reader's topics, up to TODAY_TOPIC_MAX in the
   * order they chose them, or the themes with the most stories today until
   * they choose. Sport is its own section, only for readers who chose it.
   */
  const themesQuery = useDutchThemesQuery()
  const themes = themesQuery.themes
    .filter(theme => (theme.counts.stories ?? 0) > 0)
    .sort((x, y) => (y.counts.stories ?? 0) - (x.counts.stories ?? 0))
  const sportSlug = themes.find(theme => theme.slug.includes('sport'))?.slug
  const others = themes.filter(theme => theme.slug !== sportSlug)
  /* Only topics the service has a theme for: an unknown one fails its list. */
  const chosenTopics = knownTopics(
    preferences.topics,
    themesQuery.themes.map(theme => theme.slug),
  )
  const wantsSport = !!sportSlug && chosenTopics.includes(sportSlug)
  const ownTopics = chosenTopics.filter(slug => slug !== sportSlug)
  const topicSlugs = (
    ownTopics.length
      ? ownTopics
      : others.slice(0, TODAY_TOPIC_COUNT).map(theme => theme.slug)
  ).slice(0, TODAY_TOPIC_MAX)
  /* Every other place the reader follows, as countries, in one section. */
  const placeCountries = countriesOfPlaces(preferences.places, country)
  /* Least covered first: the themes furthest from what usually leads. */
  const differentSlugs = others
    .filter(theme => !preferences.topics.includes(theme.slug))
    .filter(theme => !topicSlugs.includes(theme.slug))
    .reverse()
    .slice(0, 3)
    .map(theme => theme.slug)

  /*
   * Followed publications lead in every list (`boost`). The reader's
   * languages filter global news and topics only: local news is in the
   * place's own languages, so filtering it by theirs would empty it.
   */
  const lists: TodayListParams[] = [
    {sort: 'burst', days: 1, limit: 40, lang, boost},
    {sort: 'burst', country, days: 2, limit: 20, boost},
    ...(placeCountries.length
      ? [
          {
            sort: 'burst' as const,
            country: placeCountries.join(','),
            days: 2,
            limit: 30,
            boost,
          },
        ]
      : []),
    /*
     * HOOK(social, EUR-762): Most discussed uses the news service's `discussed`
     * sort (posts it matched to the story's articles across Bluesky), not the
     * reader's network. A version weighted by people the reader follows needs a
     * social-signal source.
     */
    {sort: 'discussed', days: 1, limit: 20, lang, boost},
    ...(wantsSport
      ? [{sort: 'burst' as const, theme: sportSlug, days: 2, limit: 12, boost}]
      : []),
    ...topicSlugs.map(slug => ({
      sort: 'burst' as const,
      theme: slug,
      days: 2,
      limit: 15,
      lang,
      boost,
    })),
    ...differentSlugs.map(slug => ({
      sort: 'burst' as const,
      theme: slug,
      days: 3,
      limit: 5,
      lang,
      boost,
    })),
  ]
  /*
   * Wait for the themes and outlets, which decide the lists, so the page
   * loads once rather than again when they arrive.
   */
  const stories = useTodayStoryLists(lists, {
    enabled: !themesQuery.isLoading && !outletsQuery.isLoading,
  })
  const [top, place, ...afterPlace] = stories.lists
  const placesList = placeCountries.length ? afterPlace.shift() : []
  const [discussed, ...rest] = afterPlace
  const sport = wantsSport ? rest.shift() : []
  const topicLists = rest.slice(0, topicSlugs.length)
  const differentLists = rest.slice(topicSlugs.length)

  const opts = useModerationOpts()
  /*
   * HOOK(video, EUR-580): Watch reads video posts from publishers' Bluesky
   * accounts because the news API does not mark articles as video. Source it
   * from the API once it flags video (EUR-580 video feeds); playback is
   * EUR-766.
   */
  const videoFeed = usePostFeedQuery(publisherFeedDescriptor('videos'))
  /*
   * Watch is chosen like the stories: publications the reader follows first,
   * then those from their places, then those in their languages, newest
   * first within each. Shorts are left out.
   */
  const publisherByDid = new Map(registry.publishers.map(p => [p.did, p]))
  const readerCountries = [country, ...placeCountries]
  const videoScore = (did: string) => {
    const publisher = publisherByDid.get(did)
    return (
      (followed.has(did) ? 4 : 0) +
      (publisher?.country && readerCountries.includes(publisher.country)
        ? 2
        : 0) +
      (publisher?.language && contentLanguages.includes(publisher.language)
        ? 1
        : 0)
    )
  }
  const videos = articlesFromPublisherFeed(
    videoFeed.data?.pages.flatMap(page => page.slices) ?? [],
  )
    .filter(article => !articleModeration(article, opts).filter)
    .map((article, index) => ({
      video: toVideoCardData(article.item.post),
      score: videoScore(article.item.post.author.did),
      index,
    }))
    .filter(
      (entry): entry is {video: VideoCardData; score: number; index: number} =>
        !!entry.video && entry.video.kind !== 'short',
    )
    .sort((x, y) => y.score - x.score || x.index - y.index)
    .map(entry => entry.video)

  const ready = !!top && !themesQuery.isLoading
  const plan = ready
    ? planTodayEdition({
        top,
        place: place ?? [],
        country,
        places: placeCountries.length
          ? {countries: placeCountries, stories: placesList ?? []}
          : undefined,
        topics: topicSlugs.map((slug, i) => ({
          slug,
          stories: topicLists[i] ?? [],
        })),
        boostTopics: ownTopics,
        discussed: discussed ?? [],
        sport: sport ?? [],
        different: differentSlugs.map((slug, i) => ({
          slug,
          stories: differentLists[i] ?? [],
        })),
      })
    : null

  const card = (story: Parameters<typeof toStoryCardModel>[0]) =>
    toStoryCardModel(story, contentLanguages, themeName)
  /*
   * HOOK(social, EUR-762): fake "Anna and Jonas are discussing this" on fixed
   * card positions. Replace with the people the reader follows who posted about
   * each story: the story's linked posts (linkedPostUris) looked up with
   * getPosts, keeping authors with viewer.following, as tierPosts does in
   * features/stories/conversation.ts, or a service endpoint that returns this
   * per story.
   */
  /* Sample "discussing" lines on a few cards, counted down the page. */
  let position = 0
  const discussingFor = () => {
    const at = SAMPLE_DISCUSSING_POSITIONS.indexOf(
      position++ as (typeof SAMPLE_DISCUSSING_POSITIONS)[number],
    )
    return SHOW_TODAY_SAMPLES && at >= 0 ? SAMPLE_DISCUSSING[at] : undefined
  }
  const cardsOf = (list: Parameters<typeof toStoryCardModel>[0][]) =>
    list
      .map(story => card(story))
      .filter((c): c is StoryCardModel => !!c)
      .map(c => ({card: c, discussing: discussingFor()}))

  /* A fixed set, never a carousel: three across, two rows when wide. */
  const watchColumns = pageWidth >= 960 ? 3 : pageWidth >= 600 ? 2 : 1
  const watch = videos.slice(0, watchColumns === 1 ? 3 : watchColumns * 2)
  /*
   * HOOK(podcasts, EUR-776): sample episodes. Replace with episodes from a
   * podcast/audio source for the reader's languages and topics. Listen is
   * hidden until then: set SHOW_LISTEN to bring the section back.
   */
  const episodes = SHOW_LISTEN && SHOW_TODAY_SAMPLES ? SAMPLE_EPISODES : []

  const sectionGap = pageWidth < 600 ? 56 : pageWidth < 960 ? 80 : 96
  /*
   * HOOK(weather, EUR-774): sample weather, placed by the device locale's
   * country. Replace with a forecast for the device's location; null hides it.
   */
  const weather = SHOW_TODAY_SAMPLES
    ? sampleWeatherFor(deviceLocales[0]?.regionCode)
    : null

  const title = (id: TodaySectionId) => {
    switch (id.kind) {
      case 'top':
        return l({message: 'Top stories', context: 'Today section'})
      case 'place':
        return id.country === 'eu'
          ? placeName('eu')
          : regionName(id.country, i18n.locale)
      case 'places':
        return l({message: 'Places you follow', context: 'Today section'})
      case 'topic':
        return themeName(id.slug)
      case 'followed':
        return l({message: 'Stories you follow', context: 'Today section'})
      case 'discussed':
        return l({message: 'Most discussed', context: 'Today section'})
      case 'sport':
        return l({message: 'Sport', context: 'Today section'})
      case 'different':
        return l({message: 'Something different', context: 'Today section'})
    }
  }

  const renderStory = (
    item: {card: StoryCardModel; discussing?: readonly string[]},
    slot: Slot,
  ) => (
    <TodayStorySlot
      story={item.card}
      slot={slot}
      discussing={item.discussing}
    />
  )
  const storySection = (
    id: TodaySectionId,
    list: Parameters<typeof toStoryCardModel>[0][],
    layout: React.ComponentProps<typeof Section>['layout'],
    extra: {description?: string; accentIndex?: number; heading?: boolean} = {},
  ) => {
    const items = cardsOf(list)
    if (items.length === 0) return null
    return (
      <Section
        testID={`todaySection-${id.kind}`}
        title={extra.heading === false ? undefined : title(id)}
        description={extra.description}
        layout={layout}
        items={items}
        keyExtractor={item => item.card.key}
        hasPicture={item => !!item.card.imageUrl}
        renderItem={renderStory}
        accentIndex={extra.accentIndex}
      />
    )
  }

  const blocks: {key: string; node: React.ReactNode}[] = []
  if (plan?.breaking) {
    blocks.push({
      key: 'breaking',
      node: storySection({kind: 'top'}, [plan.breaking], 'single', {
        heading: false,
        accentIndex: 0,
      }),
    })
  }
  let topicIndex = 0
  for (const section of plan?.sections ?? []) {
    const {id} = section
    if (id.kind === 'sport') {
      blocks.push({key: 'watch', node: watchSection()})
      blocks.push({key: 'listen', node: listenSection()})
    }
    switch (id.kind) {
      case 'top':
        blocks.push({
          key: 'top',
          node: storySection(id, section.stories, 'priority'),
        })
        break
      case 'place':
        blocks.push({
          key: `place-${id.country}`,
          node: (
            <View>
              <SectionHeading
                title={title(id)}
                description={l`News from where you live`}
              />
              {storySection(id, section.stories, 'leadList', {heading: false})}
            </View>
          ),
        })
        break
      case 'places':
        blocks.push({
          key: 'places',
          node: storySection(id, section.stories, 'leadList', {
            description: l`News from the other places you follow`,
          }),
        })
        break
      case 'topic':
        blocks.push({
          key: `topic-${id.slug}`,
          node: storySection(
            id,
            section.stories,
            topicIndex++ % 2 === 0 ? 'mediumRow' : 'leadList',
          ),
        })
        break
      case 'followed':
        blocks.push({
          key: 'followed',
          node: storySection(id, section.stories, 'list', {
            description: l`What’s new in the stories you’re following`,
          }),
        })
        break
      case 'discussed':
        blocks.push({
          key: 'discussed',
          node: storySection(id, section.stories, 'ranked', {
            description: l`What people are talking about today`,
          }),
        })
        break
      case 'sport':
        blocks.push({
          key: 'sport',
          node: (
            <View style={[{gap: 24}]}>
              <SectionHeading title={title(id)} />
              {/*
               * HOOK(sport, EUR-775): sample results. Replace with results for
               * the reader's country and big international competitions.
               */}
              {SHOW_TODAY_SAMPLES && (
                <SportResults
                  groups={SAMPLE_RESULTS}
                  columns={pageWidth >= 720 ? 2 : 1}
                />
              )}
              {storySection(id, section.stories, 'mediumRow', {heading: false})}
            </View>
          ),
        })
        break
      case 'different':
        blocks.push({
          key: 'different',
          node: storySection(id, section.stories, 'single', {
            description: l`One story from outside your usual interests`,
          }),
        })
        break
    }
  }
  if (plan && !plan.sections.some(s => s.id.kind === 'sport')) {
    blocks.push({key: 'watch', node: watchSection()})
    blocks.push({key: 'listen', node: listenSection()})
  }

  function watchSection() {
    if (watch.length === 0) return null
    const rows: VideoCardData[][] = []
    for (let i = 0; i < watch.length; i += watchColumns) {
      rows.push(watch.slice(i, i + watchColumns))
    }
    return (
      <View testID="todaySection-watch">
        <SectionHeading
          title={l({message: 'Watch', context: 'Today section: videos'})}
        />
        <View style={[{gap: 20}]}>
          {rows.map(row => (
            <View
              key={row[0].key}
              style={[a.flex_row, a.align_stretch, {gap: 20}]}>
              {row.map(video => (
                <View key={video.key} style={[a.flex_1]}>
                  <VideoCard video={video} />
                </View>
              ))}
              {Array.from({length: watchColumns - row.length}, (_, i) => (
                <View key={`space-${i}`} style={[a.flex_1]} />
              ))}
            </View>
          ))}
        </View>
      </View>
    )
  }

  /* Sample episodes until real podcast data arrives (EUR-776). */
  function listenSection() {
    if (episodes.length === 0) return null
    return (
      <Section
        testID="todaySection-listen"
        title={l({message: 'Listen', context: 'Today section: podcasts'})}
        layout="mediumRow"
        items={episodes}
        keyExtractor={episode => episode.key}
        hasPicture={() => true}
        renderItem={episode => <AudioCard episode={episode} />}
      />
    )
  }

  const main = (
    <View style={[a.flex_1, {gap: sectionGap}]}>
      <TodayWelcome
        name={name}
        edition={edition}
        now={now}
        welcome={firstVisit ? welcomeLine() : undefined}
        onChangeToday={stories.available ? openPreferences : undefined}
        aside={
          weather ? (
            <WeatherCard weather={weather} now={now} compact />
          ) : undefined
        }
      />
      {!stories.available ? (
        <View testID="todaySignedOut" style={[a.gap_sm, {maxWidth: 560}]}>
          <Text style={[a.text_xl, a.font_bold, t.atoms.text]}>
            {l`Sign in to see today’s stories`}
          </Text>
          <Text
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
            {l`Today is put together from the news service, which needs an account.`}
          </Text>
        </View>
      ) : stories.allFailed ? (
        <StoriesError
          error={stories.firstError}
          onRetry={() => void stories.refetch()}
        />
      ) : !plan ? (
        <View style={[a.py_5xl, a.align_center]}>
          <ActivityIndicator color={t.atoms.text_contrast_medium.color} />
        </View>
      ) : (
        <>
          {blocks
            .filter(block => block.node != null)
            .map(block => (
              <View key={block.key}>{block.node}</View>
            ))}
          <TodayEnd edition={edition} onChangeToday={openPreferences} />
        </>
      )}
    </View>
  )

  return (
    <Layout.Screen
      testID="todayScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[
          {paddingTop: pageWidth < 600 ? 32 : 56},
          a.pb_5xl,
        ]}>
        <View
          onLayout={(e: LayoutChangeEvent) =>
            setPageWidth(Math.round(e.nativeEvent.layout.width))
          }>
          <SectionColumn>
            <View
              style={[a.w_full, {maxWidth: TODAY_MAX_WIDTH}, a.self_center]}>
              {main}
            </View>
          </SectionColumn>
        </View>
      </Layout.Content>
      <PreferencesSheet control={preferencesControl} />
      {reveal && <TodayReveal name={name} />}
    </Layout.Screen>
  )

  /** The first Today's welcome line: simple, the same for everyone. */
  function welcomeLine() {
    return l`Here’s what’s going on in your world today.`
  }
}
