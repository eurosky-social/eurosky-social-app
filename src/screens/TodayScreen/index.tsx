import {useCallback, useEffect, useRef, useState} from 'react'
import {type LayoutChangeEvent, useWindowDimensions, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useFocusEffect} from '@react-navigation/native'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {useProfileQuery} from '#/state/queries/profile'
import {useSession} from '#/state/session'
import {usePublicationProfiles} from '#/screens/Publisher/components/covers'
import {atoms as a, useTheme} from '#/alf'
import {ButtonText} from '#/components/Button'
import {useDialogControl} from '#/components/Dialog'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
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
import {useDutchThemesQuery, useThemeName} from '#/features/news/dutch/queries'
import {useNewsPreferences} from '#/features/newsPreferences'
import {PreferencesSheet} from '#/features/newsPreferences/components/PreferencesSheet'
import {
  useExcludedPublications,
  useExcludedPublicationsLoading,
} from '#/features/newsPreferences/excluded'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {usePlaceNames} from '#/features/newsPreferences/names'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {StoriesError} from '#/features/stories/components/StoriesMessage'
import {regionName} from '#/features/stories/components/StoryStats'
import {isNewsAccessError} from '#/features/stories/errors'
import {withoutPublications} from '#/features/stories/excluded'
import {readableListStories} from '#/features/stories/readableList'
import {useWaitedTooLong} from '#/features/stories/slow'
import {AudioCard} from '#/features/today/components/AudioCard'
import {LocationPrompt} from '#/features/today/components/LocationPrompt'
import {SportResults} from '#/features/today/components/SportResults'
import {TodayEnd} from '#/features/today/components/TodayEnd'
import {TodayReveal} from '#/features/today/components/TodayReveal'
import {TodayStale} from '#/features/today/components/TodayStale'
import {
  TodayIncomplete,
  TodayLoading,
} from '#/features/today/components/TodayStatus'
import {TodayStorySlot} from '#/features/today/components/TodayStorySlot'
import {TodayWelcome} from '#/features/today/components/TodayWelcome'
import {WeatherCard} from '#/features/today/components/WeatherCard'
import {useFollowedDiscussers} from '#/features/today/discussing'
import {editionAt, greetingName} from '#/features/today/edition'
import {useDeviceLocation} from '#/features/today/location'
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
  type TodaySectionId,
} from '#/features/today/plan'
import {
  type TodayListParams,
  useTodayStoryLists,
} from '#/features/today/queries'
import {clearReveal, revealPending} from '#/features/today/reveal'
import {
  SAMPLE_EPISODES,
  SAMPLE_RESULTS,
  sampleWeatherFor,
  SHOW_TODAY_SAMPLES,
} from '#/features/today/sample'
import {useWatch} from '#/features/watch/useWatch'
import {type app} from '#/lexicons'

/** Listen (podcasts) is hidden until there is real podcast data. */
const SHOW_LISTEN = false

/*
 * The longest Today waits for what decides its lists (themes, outlets,
 * follows, unticked publications) before asking with what it has: past this
 * a page waiting on one slow read looks stuck.
 */
const DECIDING_WAIT_MS = 5_000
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
  /*
   * Local news is for where the reader lives, or where they are when they
   * have not said and let the app use their location. Neither: no local
   * news, and an offer to use the location instead.
   */
  const {location, ask: askLocation} = useDeviceLocation()
  const here = location.status === 'found' ? location.country : undefined
  const country = countryCode(preferences.home) ?? here
  const [now] = useState(() => new Date())
  const edition = editionAt(now)
  /*
   * The same news languages as Stories and the story page: the reader's own
   * once chosen in setup; until then Bluesky's, then the app's and device's.
   */
  const contentLanguages = useNewsLanguages()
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
  const {followed, isPending: followsPending} = usePublicationProfiles(
    registry.publishers,
    registry.pending ? [] : publisherProfileBatches(registry),
  )
  /*
   * By DID, and only outlets the news service reads: one it does not know
   * fails the whole request (EUR-806).
   */
  /* Publications unticked in Mu Social stay off Today (Barry, 2026-12-16). */
  const excluded = useExcludedPublications()
  const excludedLoading = useExcludedPublicationsLoading()
  const followedDids = knownOutlets(
    registry.publishers
      .filter(p => followed.has(p.did) && !excluded.has(p.did))
      .map(p => p.did),
    registry.serviceDids ? [...registry.serviceDids] : undefined,
  )
  const boost = followedDids.length ? followedDids.join(',') : undefined
  const languages = newsLanguages(contentLanguages)
  const lang = languages.length ? languages.join(',') : undefined

  const {currentAccount} = useSession()
  const profile = useProfileQuery({did: currentAccount?.did})
  /* The whole Bluesky display name, if there is one. */
  const name = greetingName(profile.data?.displayName)

  /*
   * One topic section for each of the reader's topics, in the order they
   * chose them, or the themes with the most stories today until they
   * choose. Sport is its own section, only for readers who chose it.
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
  const topicSlugs = ownTopics.length
    ? ownTopics
    : others.slice(0, TODAY_TOPIC_COUNT).map(theme => theme.slug)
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
   * languages filter every list, local news included: there is no value in
   * a story the reader can't read, so a place with no coverage in their
   * languages shows no section (Barry, 2026-12-16).
   */
  const lists: TodayListParams[] = [
    {sort: 'burst', days: 1, limit: 40, lang, boost},
    ...(country
      ? [{sort: 'burst' as const, country, days: 2, limit: 20, lang, boost}]
      : []),
    ...(placeCountries.length
      ? [
          {
            sort: 'burst' as const,
            country: placeCountries.join(','),
            days: 2,
            limit: 30,
            lang,
            boost,
          },
        ]
      : []),
    /*
     * The publications the reader follows, even the small ones whose stories
     * no other outlet covered, so following one always shows on Today.
     */
    ...(boost
      ? [
          {
            sort: 'burst' as const,
            outlet: boost,
            minOutlets: 1,
            days: 2,
            limit: 20,
            lang,
          },
        ]
      : []),
    /*
     * HOOK(social, EUR-762): Most discussed uses the news service's `discussed`
     * sort (posts it matched to the story's articles across Bluesky), not the
     * reader's network. A version weighted by people the reader follows needs a
     * social-signal source.
     */
    {sort: 'discussed', days: 1, limit: 30, lang, boost},
    ...(wantsSport
      ? [{sort: 'burst' as const, theme: sportSlug, days: 2, limit: 12, boost}]
      : []),
    ...topicSlugs.map(slug => ({
      sort: 'burst' as const,
      theme: slug,
      days: 2,
      limit: 20,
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
   * Wait for what decides the lists - the themes, the outlets, which of them
   * the reader follows and which they unticked - so the page asks once
   * rather than again as each arrives. Asking again changed every list at
   * once, and the news service timed out on all of them together. But only
   * for a few seconds: then the lists are asked with what is known, and the
   * last Top stories show in the meantime.
   */
  const decided =
    !themesQuery.isLoading &&
    !registry.pending &&
    !followsPending &&
    !excludedLoading
  const waitedTooLong = useWaitedTooLong(!decided, DECIDING_WAIT_MS)
  const stories = useTodayStoryLists(lists, {
    enabled: decided || waitedTooLong,
  })
  /*
   * Languages are a filter: stories the reader can read nothing of go, and
   * the rest are shown by what they can read. This also covers a list the
   * service read without the languages after rejecting them (EUR-806).
   * Then the publications the reader unticked in Mu Social go.
   */
  const [top, ...afterTop] = stories.lists.map(
    list =>
      list &&
      withoutPublications(
        readableListStories(list, contentLanguages),
        excluded,
      ),
  )
  const place = country ? afterTop.shift() : []
  const placesList = placeCountries.length ? afterTop.shift() : []
  const publicationsList = boost ? afterTop.shift() : []
  const [discussed, ...rest] = afterTop
  const sport = wantsSport ? rest.shift() : []
  const topicLists = rest.slice(0, topicSlugs.length)
  const differentLists = rest.slice(topicSlugs.length)

  /*
   * Watch's top landscape videos, ranked as on the Watch page: followed
   * publications, then the reader's places, then their languages, lifted by
   * trending. No shorts.
   */
  const videos = useWatch().plan.ranked.map(video => video.card)

  const ready = !!top && (!themesQuery.isLoading || waitedTooLong)
  const plan = ready
    ? planTodayEdition({
        top,
        place: place ?? [],
        country,
        publications: publicationsList ?? [],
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
   * Who the reader follows on Bluesky is discussing each story: real people
   * only, never a publication, and no label when there is no one.
   */
  const discussers = useFollowedDiscussers(
    plan
      ? [
          ...(plan.breaking ? [plan.breaking] : []),
          ...plan.sections.flatMap(section => section.stories),
        ]
      : [],
    registry.serviceDids ? [...registry.serviceDids] : undefined,
  )
  const cardsOf = (list: Parameters<typeof toStoryCardModel>[0][]) =>
    list.flatMap(story => {
      const c = card(story)
      return c ? [{card: c, discussing: discussers.get(story.key)}] : []
    })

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
   * HOOK(weather, EUR-774): sample weather, placed in the capital of the
   * country the reader is in, and only when they let the app use their
   * location. Replace with a forecast for that position; null hides it.
   */
  const weather = SHOW_TODAY_SAMPLES && here ? sampleWeatherFor(here) : null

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
      case 'publications':
        return l({
          message: 'From publications you follow',
          context: 'Today section',
        })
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
    item: {
      card: StoryCardModel
      discussing?: readonly app.bsky.actor.defs.ProfileViewBasic[]
    },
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
      case 'publications':
        blocks.push({
          key: 'publications',
          node: storySection(id, section.stories, 'grid'),
        })
        break
      case 'topic':
        blocks.push({
          key: `topic-${id.slug}`,
          node: storySection(id, section.stories, 'grid'),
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
              {storySection(id, section.stories, 'grid', {heading: false})}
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
        <View style={[a.flex_row, a.pt_lg]}>
          <Link
            testID="todayWatchMore"
            to="/watch"
            label={l`See more on Watch`}
            color="secondary"
            size="small">
            <ButtonText>
              <Trans>More on Watch</Trans>
            </ButtonText>
          </Link>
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

  /* The header leads straight into Top stories: half the usual gap. */
  const headerGap = sectionGap / 2
  const main = (
    <View style={[a.flex_1, {gap: sectionGap}]}>
      <TodayWelcome
        style={{marginBottom: headerGap - sectionGap}}
        name={name}
        edition={edition}
        now={now}
        welcome={firstVisit ? welcomeLine() : undefined}
        updatedAt={stories.updatedAt}
        onChangeToday={stories.available ? openPreferences : undefined}
        aside={
          weather ? (
            <WeatherCard weather={weather} now={now} compact />
          ) : stories.available &&
            (location.status === 'askable' || location.status === 'asking') ? (
            <LocationPrompt
              onAsk={() => void askLocation()}
              asking={location.status === 'asking'}
            />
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
        isNewsAccessError(stories.firstError) ? (
          <StoriesError error={stories.firstError} />
        ) : (
          <TodayIncomplete
            nothingLoaded
            error={stories.firstError}
            onRetry={() => void stories.retryFailed()}
          />
        )
      ) : !plan ? (
        <TodayLoading slow={stories.slow} />
      ) : (
        <>
          {stories.refreshFailed && (
            <TodayStale
              updatedAt={stories.updatedAt}
              now={now}
              onRetry={() => void stories.retryFailed()}
            />
          )}
          {blocks
            .filter(block => block.node != null)
            .map(block => (
              <View key={block.key}>{block.node}</View>
            ))}
          {/*
           * "You're up to date" only once every section has loaded: while
           * some are coming it would be early, and when some failed it would
           * hide the failure. Above an older edition the notice at the top
           * says so already.
           */}
          {stories.loading ? (
            <TodayLoading slow={stories.slow} />
          ) : stories.refreshFailed ? null : stories.failedCount > 0 ? (
            <TodayIncomplete
              error={stories.firstError}
              onRetry={() => void stories.retryFailed()}
            />
          ) : (
            <TodayEnd edition={edition} onChangeToday={openPreferences} />
          )}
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
          <SectionColumn>{main}</SectionColumn>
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
