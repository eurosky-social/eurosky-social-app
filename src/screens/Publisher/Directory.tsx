import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useInfiniteScroll} from '#/lib/hooks/useInfiniteScroll'
import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {codeToLanguageName, regionName} from '#/locale/helpers'
import {
  PublisherCover,
  usePublicationProfiles,
} from '#/screens/Publisher/components/covers'
import {atoms as a, useBreakpoints} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {SearchInput} from '#/components/forms/SearchInput'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {PageHeader} from '#/components/news/PageHeader'
import {countryFlag} from '#/components/news/PublicationCard'
import {
  type CoverSize,
  Section,
  SectionHeading,
  SectionStack,
  useNewsSurfaces,
} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {IS_NATIVE} from '#/env'
import {useDutchThemesQuery, useThemeName} from '#/features/news/dutch/queries'
import {useNewsPreferences} from '#/features/newsPreferences'
import {useExcludedPublications} from '#/features/newsPreferences/excluded'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {isCountry} from '#/features/newsPreferences/places'
import {placeSections} from '#/features/newsPreferences/today'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {
  byFollowers,
  matchesSearch,
  publicationKind,
  type PublicationSection,
  publicationSections,
} from '#/features/publishers/publications'
import {
  type Publisher,
  usePublisherRegistry,
} from '#/features/publishers/registry'
import {knownTopics} from '#/features/today/personalise'
import {countriesOfPlaces, TODAY_TOPIC_COUNT} from '#/features/today/plan'

/** Search results at first, and added near the end of the list. */
const PAGE_SIZE = 24
/** About how many covers a small row shows: one full row when wide. */
const SMALL_ROW_TARGET = 8
const DAY_MS = 24 * 60 * 60 * 1000

/** A link to the full list, filtered. */
export function allPublicationsHref(filter: Record<string, string> = {}) {
  const query = new URLSearchParams(filter).toString()
  return query ? `/publications/all?${query}` : '/publications/all'
}

/**
 * Publications: publishers as publication covers, in two halves (see
 * `publicationSections`). For you comes from the reader's choices; Beyond
 * your picks shows the range of what's there. The full list is a page of its
 * own (`AllPublicationsScreen`), linked at the end and from each row, so this
 * page draws about a hundred covers at most. Search covers every publisher.
 */
export function PublisherDirectoryScreen() {
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  /* The page's width, for a smaller top margin on phones. */
  useSetTitle(l({message: 'Publications', context: 'news app navigation'}))
  const registry = usePublisherRegistry()
  const themeName = useThemeName()
  const [query, setQuery] = useState('')
  const [count, setCount] = useState(PAGE_SIZE)
  /* Fixed while the page is open, so rows don't reorder under the reader. */
  const [day] = useState(() => Math.floor(Date.now() / DAY_MS))
  /* Native: a page was added and the list has not reported its new height. */
  const [adding, setAdding] = useState(false)

  /*
   * HOOK(outlets, EUR-797): every publisher profile is loaded just to read
   * follower counts and follows for the rows. Replace with counts from the
   * news service.
   */
  const {
    opts,
    profileByDid,
    visible,
    followers,
    followed,
    isError,
    updatedAt,
    refetch,
  } = usePublicationProfiles(
    registry.publishers,
    registry.pending ? [] : publisherProfileBatches(registry),
  )

  /*
   * The reader's choices from news setup. Without them: no place rows, the
   * news languages' own fallbacks, and the busiest topics. Local rows come
   * only from the places the reader follows (Barry, 2026-12-18): one country
   * gets its own row, local titles first; more places share one row.
   */
  const {preferences} = useNewsPreferences()
  const localPlaces = placeSections(preferences)
  const country =
    localPlaces.length === 1 && isCountry(localPlaces[0])
      ? localPlaces[0]
      : undefined
  /* The EU and continents count as their countries; Global adds none. */
  const places = countriesOfPlaces(preferences.places)
  const languages = useNewsLanguages()
  const themesQuery = useDutchThemesQuery()
  const chosenTopics = knownTopics(
    preferences.topics,
    themesQuery.themes.map(theme => theme.slug),
  )
  const topics = chosenTopics.length
    ? chosenTopics
    : themesQuery.themes
        .filter(theme => (theme.counts.stories ?? 0) > 0)
        .filter(theme => !theme.slug.includes('sport'))
        .sort((x, y) => (y.counts.stories ?? 0) - (x.counts.stories ?? 0))
        .slice(0, TODAY_TOPIC_COUNT)
        .map(theme => theme.slug)

  const searching = query.trim().length > 0
  /*
   * Publications unticked in Mu Social stay out of the rows, but search and
   * the full list still find them (Barry, 2026-12-16).
   */
  const excluded = useExcludedPublications()
  const {recommended, popular} = publicationSections({
    publishers: visible.filter(publisher => !excluded.has(publisher.did)),
    followers,
    followed,
    country,
    places,
    languages,
    topics,
    day,
  })
  const results = searching
    ? byFollowers(
        visible.filter(publisher => matchesSearch(publisher, query)),
        followers,
      )
    : []
  const shown = results.slice(0, count)

  const {sentinel, ...scroll} = useInfiniteScroll({
    hasNextPage: shown.length < results.length,
    /*
     * Adding a page is synchronous, but on native the scroll metrics are stale
     * until the list reports its new height; asking again before that would
     * run through the whole registry. On web the hook measures the DOM itself.
     */
    isFetchingNextPage: adding,
    isError: false,
    fetchNextPage: () => {
      if (IS_NATIVE) setAdding(true)
      setCount(current => current + PAGE_SIZE)
      return Promise.resolve()
    },
  })

  const header = (
    s: PublicationSection,
  ): {title: string; description?: string; filter?: Record<string, string>} => {
    const group = s.group
    switch (group.type) {
      case 'places':
        return {
          title: l({
            message: 'From places you follow',
            comment:
              'Publications row: titles from the other places the reader follows',
          }),
          description: l`One from each place in turn`,
        }
      case 'home': {
        const name = regionName(group.country.toUpperCase(), i18n.locale)
        return {
          title: `${countryFlag(group.country)} ${l({
            message: `From ${name}`,
            comment: 'Publications row: titles from the reader’s country',
          })}`,
          description:
            s.publishers[0] && publicationKind(s.publishers[0]) === 'local'
              ? l`Local and regional titles first`
              : undefined,
          filter: {country: group.country},
        }
      }
      case 'topic': {
        const name = themeName(group.theme)
        return {
          title: l({
            message: `Specialists in ${name}`,
            comment: 'Publications row: titles that cover this topic most',
          }),
          description: l`By how much of their coverage is about it`,
        }
      }
      case 'similar':
        return {
          title: l`Like the publications you follow`,
          description: l`The same kind of title, in the same language`,
        }
      case 'kind': {
        const titles = {
          broadcaster: l`Broadcasters across Europe`,
          investigative: l`Investigative journalism`,
          international: l`European titles and news agencies`,
          magazine: l`Magazines and weeklies`,
          specialist: l`Business, tech and sport`,
        }
        return {title: titles[group.kind], filter: {kind: group.kind}}
      }
      case 'readerLanguage': {
        const name = codeToLanguageName(group.language, i18n.locale)
        const homeName = country
          ? regionName(country.toUpperCase(), i18n.locale)
          : undefined
        return {
          title: l({
            message: `In ${name}`,
            comment:
              'Publications row: titles in one of the reader’s languages',
          }),
          description: homeName
            ? l({
                message: `From outside ${homeName}`,
                comment: 'Publications row: titles from other countries',
              })
            : undefined,
          filter: {language: group.language},
        }
      }
      case 'localElsewhere':
        return {
          title: l`Local and regional titles`,
          description: l`City and regional newsrooms elsewhere, in your languages`,
          filter: {kind: 'local'},
        }
      case 'niche':
        return {
          title: l`Investigative and specialist titles`,
          description: l`Smaller newsrooms that go deep on one beat, in your languages`,
        }
      case 'mostFollowed':
        return {
          title: l`Most followed`,
          description: l`By followers on Bluesky`,
        }
      case 'trending':
        return {
          title: l`Busiest today`,
          description: l`The titles reporting on the most stories right now`,
        }
    }
  }

  const cover = (publisher: Publisher, size: CoverSize) => (
    <PublisherCover
      publisher={publisher}
      size={size}
      profile={profileByDid.get(publisher.did)}
      opts={opts}
    />
  )

  const row = (s: PublicationSection) => {
    const {title, description, filter} = header(s)
    return (
      <Section
        key={s.key}
        testID={`publicationsRow-${s.key}`}
        title={title}
        description={description}
        /* Small rows reflow onto more rows rather than scroll sideways. */
        layout={s.size === 'small' ? 'coverGrid' : 'coverRow'}
        coverSize={s.size}
        wholeRowsNear={s.size === 'small' ? SMALL_ROW_TARGET : undefined}
        items={s.publishers}
        keyExtractor={publisher => publisher.id}
        hasPicture={() => true}
        renderItem={(publisher, slot) =>
          cover(publisher, slot.size === 'list' ? s.size : slot.size)
        }
        actions={
          filter
            ? [
                {
                  label: l`See all: ${title}`,
                  text: l({
                    message: 'See all',
                    context: 'button to the full list of a row of publications',
                  }),
                  to: allPublicationsHref(filter),
                },
              ]
            : []
        }
      />
    )
  }

  return (
    <Layout.Screen
      testID="publisherDirectoryScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        testID="publisherDirectoryScroll"
        {...scroll}
        onContentSizeChange={(width, height) => {
          /* Native only; the web hook watches a sentinel instead. */
          const measure: {
            onContentSizeChange?: (width: number, height: number) => void
          } = scroll
          measure.onContentSizeChange?.(width, height)
          setAdding(false)
        }}
        style={{backgroundColor: surfaces.page}}
        contentContainerStyle={[a.pb_4xl]}>
        <View>
          <SectionStack testID="publisherDirectoryList">
            <DirectoryHeader
              updatedAt={updatedAt}
              query={query}
              onQuery={value => {
                setQuery(value)
                setCount(PAGE_SIZE)
                setAdding(false)
              }}
            />
            {isError && (
              <View style={[a.align_center, a.gap_md]}>
                <Text>
                  <Trans>Couldn’t load publications.</Trans>
                </Text>
                <Button
                  label={l`Try again`}
                  color="secondary"
                  size="small"
                  onPress={refetch}>
                  <ButtonText>
                    <Trans>Try again</Trans>
                  </ButtonText>
                </Button>
              </View>
            )}
            {registry.pending ? (
              <View style={[a.p_lg, a.align_center]}>
                <Loader size="lg" />
              </View>
            ) : searching ? (
              shown.length > 0 ? (
                <Section
                  testID="publicationsResults"
                  title={l({
                    message: 'Results',
                    comment: 'Publications: titles matching a search',
                  })}
                  layout="coverGrid"
                  coverSize="medium"
                  items={shown}
                  keyExtractor={publisher => publisher.id}
                  hasPicture={() => true}
                  renderItem={(publisher, slot) =>
                    cover(
                      publisher,
                      slot.size === 'list' ? 'medium' : slot.size,
                    )
                  }
                />
              ) : (
                <Text
                  style={[a.text_md, a.text_center, a.py_2xl]}
                  testID="publicationsEmpty">
                  <Trans>No publications match.</Trans>
                </Text>
              )
            ) : (
              <>
                {recommended.length > 0 && (
                  <>
                    <SectionHeading
                      titleSize="display"
                      title={l({
                        message: 'Recommended for you',
                        comment:
                          'Publications: rows from the reader’s places, languages, topics and follows',
                      })}
                      description={l`Picked for where you live, the languages you read, the topics you care about and the titles you already follow.`}
                    />
                    {recommended.map(row)}
                  </>
                )}
                {popular.length > 0 && (
                  <>
                    <SectionHeading
                      titleSize="display"
                      title={l({
                        message: 'Popular and trending',
                        comment:
                          'Publications: the most followed and busiest titles, then the range of kinds of publication',
                      })}
                      description={l`What readers follow most and who’s covering the most stories today, then broadcasters, investigative newsrooms and titles from across Europe.`}
                    />
                    {popular.map(row)}
                  </>
                )}
                <BrowseAll count={visible.length} />
              </>
            )}
          </SectionStack>
        </View>
        {sentinel}
      </Layout.Content>
    </Layout.Screen>
  )
}

/** The shared page header, with search across every title below it. */
function DirectoryHeader({
  query,
  onQuery,
  updatedAt,
}: {
  query: string
  onQuery: (value: string) => void
  updatedAt?: number
}) {
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  return (
    <PageHeader
      title={l({message: 'Publications', context: 'news app navigation'})}
      description={l`The newsrooms publishing on Mu News, from city papers to Europe’s broadcasters. Follow them to see their stories first.`}
      updatedAt={updatedAt}>
      <View style={[gtMobile ? {maxWidth: 480} : a.w_full]}>
        <SearchInput
          testID="publicationsSearch"
          label={l`Search publications`}
          placeholder={l`Search publications`}
          value={query}
          onChangeText={onQuery}
          onClearText={() => onQuery('')}
        />
      </View>
    </PageHeader>
  )
}

/** The way to the full list, at the end of the page. */
function BrowseAll({count}: {count: number}) {
  const {t: l} = useLingui()
  return (
    <View style={[a.align_center, a.py_xl]}>
      <Link
        testID="publicationsBrowseAll"
        to={allPublicationsHref()}
        label={l`Browse all publications`}
        color="secondary"
        size="large">
        <ButtonText>
          <Trans>Browse all {count} publications</Trans>
        </ButtonText>
      </Link>
    </View>
  )
}
