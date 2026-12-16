import {useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useInfiniteScroll} from '#/lib/hooks/useInfiniteScroll'
import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
  type NavigationProp,
} from '#/lib/routes/types'
import {codeToLanguageName, regionName} from '#/locale/helpers'
import {
  ALL,
  FilterSelect,
  PublisherCover,
  useKindLabel,
  usePublicationProfiles,
} from '#/screens/Publisher/components/covers'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {SearchInput} from '#/components/forms/SearchInput'
import {ArrowLeft_Stroke2_Corner0_Rounded as ArrowLeft} from '#/components/icons/Arrow'
import * as Layout from '#/components/Layout'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Section, SectionStack, useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {IS_NATIVE} from '#/env'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {
  byName,
  matchesSearch,
  PUBLICATION_KINDS,
  type PublicationKind,
  publicationKind,
} from '#/features/publishers/publications'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {isReadable} from '#/features/stories/language'

/**
 * Covers in a page. Profiles and pictures load a page at a time, as the
 * reader reaches it, so the list costs the same whether the registry has
 * three hundred titles or three thousand.
 */
const PAGE_SIZE = 24
/** The language filter's default: the reader's own news languages. */
const YOURS = 'yours'

type Props = NativeStackScreenProps<CommonNavigatorParams, 'PublicationsAll'>

/**
 * Every publication, A to Z, with search and filters for kind, country and
 * language. The filters live in the address, so a filtered list can be
 * linked to; each Publications row's “See all” opens it filtered. The
 * language filter starts on the reader's own languages, as every row on
 * Publications does, and can be set to all of them.
 *
 * HOOK(outlets, EUR-797): the whole registry is filtered and searched on the
 * device. Move search and paging to the news service once it has thousands
 * of titles.
 */
export function AllPublicationsScreen({route}: Props) {
  const {t: l, i18n} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const surfaces = useNewsSurfaces()
  const kindLabel = useKindLabel()
  const [pageWidth, setPageWidth] = useState(0)
  useSetTitle(l`All publications`)
  const registry = usePublisherRegistry()
  const params = route.params ?? {}
  const [query, setQuery] = useState(params.q ?? '')
  /* A kind from an old or mistyped link shows everything. */
  const kind = PUBLICATION_KINDS.some(k => k === params.kind)
    ? params.kind!
    : ALL
  const country = params.country?.toLowerCase() ?? ALL
  const language = params.language ?? YOURS
  const newsLanguages = useNewsLanguages()
  const [count, setCount] = useState(PAGE_SIZE)
  /* Native: a page was added and the list has not reported its new height. */
  const [adding, setAdding] = useState(false)

  const languages = [
    ...new Set(registry.publishers.flatMap(p => p.language ?? [])),
  ]
    .map(code => ({value: code, label: codeToLanguageName(code, i18n.locale)}))
    .sort((x, y) => x.label.localeCompare(y.label, i18n.locale))
  const countries = [
    ...new Set(
      registry.publishers.flatMap(p => p.country?.toLowerCase() ?? []),
    ),
  ]
    .map(code => ({
      value: code,
      label: regionName(code.toUpperCase(), i18n.locale),
    }))
    .sort((x, y) => x.label.localeCompare(y.label, i18n.locale))
  const kinds = PUBLICATION_KINDS.filter(k =>
    registry.publishers.some(p => publicationKind(p) === k),
  ).map(k => ({value: k, label: kindLabel(k)}))

  const matching = byName(
    registry.publishers.filter(
      publisher =>
        (kind === ALL || publicationKind(publisher) === kind) &&
        (country === ALL || publisher.country?.toLowerCase() === country) &&
        (language === ALL ||
          (language === YOURS
            ? !publisher.language ||
              isReadable(publisher.language, newsLanguages)
            : publisher.language === language)) &&
        matchesSearch(publisher, query),
    ),
    i18n.locale,
  )
  const page = registry.pending ? [] : matching.slice(0, count)
  /* One batch per page, so earlier pages keep their cache as more load. */
  const batches: string[][] = []
  for (let i = 0; i < page.length; i += PAGE_SIZE) {
    batches.push(page.slice(i, i + PAGE_SIZE).map(p => p.did))
  }
  const {opts, profileByDid, visible, isError, refetch} =
    usePublicationProfiles(page, batches)

  const setFilter = (key: 'kind' | 'country' | 'language', value: string) => {
    setCount(PAGE_SIZE)
    setAdding(false)
    /* No language in the address means the reader's own, so “all” is kept. */
    const unset = key === 'language' ? YOURS : ALL
    navigation.setParams({
      ...params,
      [key]: value === unset ? undefined : value,
    })
  }

  const {sentinel, ...scroll} = useInfiniteScroll({
    hasNextPage: page.length < matching.length,
    isFetchingNextPage: adding,
    isError: false,
    fetchNextPage: () => {
      if (IS_NATIVE) setAdding(true)
      setCount(current => current + PAGE_SIZE)
      return Promise.resolve()
    },
  })

  return (
    <Layout.Screen
      testID="allPublicationsScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <Layout.Content
        webPageScroll
        testID="allPublicationsScroll"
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
        contentContainerStyle={[
          {paddingTop: pageWidth > 0 && pageWidth < 600 ? 24 : 40},
          a.pb_4xl,
        ]}>
        <View onLayout={e => setPageWidth(e.nativeEvent.layout.width)}>
          <SectionStack testID="allPublicationsList">
            <PageHeader count={matching.length} />
            <Filters
              query={query}
              onQuery={value => {
                setQuery(value)
                setCount(PAGE_SIZE)
                setAdding(false)
              }}
              kinds={kinds}
              kind={kind}
              onKind={value => setFilter('kind', value)}
              countries={countries}
              country={country}
              onCountry={value => setFilter('country', value)}
              languages={languages}
              showLanguages={
                languages.length > 1 ||
                registry.publishers.some(
                  p => !!p.language && !isReadable(p.language, newsLanguages),
                )
              }
              language={language}
              onLanguage={value => setFilter('language', value)}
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
            ) : visible.length > 0 ? (
              <Section
                testID="allPublicationsGrid"
                layout="coverGrid"
                coverSize="medium"
                items={visible}
                keyExtractor={publisher => publisher.id}
                hasPicture={() => true}
                renderItem={(publisher, slot) => (
                  <PublisherCover
                    publisher={publisher}
                    size={slot.size === 'list' ? 'medium' : slot.size}
                    profile={profileByDid.get(publisher.did)}
                    opts={opts}
                  />
                )}
              />
            ) : (
              <Text
                style={[a.text_md, a.text_center, a.py_2xl]}
                testID="allPublicationsEmpty">
                <Trans>No publications match.</Trans>
              </Text>
            )}
          </SectionStack>
        </View>
        {sentinel}
      </Layout.Content>
    </Layout.Screen>
  )
}

/** A way back to Publications, the page's title and how many it lists. */
function PageHeader({count}: {count: number}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  return (
    <View style={[a.align_start, {gap: 12}]}>
      <Link
        testID="allPublicationsBack"
        to="/publications"
        label={l`Back to Publications`}
        color="secondary"
        size="small">
        <ButtonIcon icon={ArrowLeft} />
        <ButtonText>
          <Trans context="news app navigation">Publications</Trans>
        </ButtonText>
      </Link>
      <View style={[{gap: 8}]}>
        <Text
          accessibilityRole="header"
          style={[
            {fontWeight: '800'},
            gtMobile
              ? {fontSize: 56, lineHeight: 60, letterSpacing: -1.4}
              : {fontSize: 40, lineHeight: 44, letterSpacing: -1},
            t.atoms.text,
          ]}>
          <Trans>All publications</Trans>
        </Text>
        <Text
          style={[
            {fontSize: 18, lineHeight: 26},
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>{count} publications, A to Z</Trans>
        </Text>
      </View>
    </View>
  )
}

type Option = {value: string; label: string}

/** Search, then kind, country and language. */
function Filters({
  query,
  onQuery,
  kinds,
  kind,
  onKind,
  countries,
  country,
  onCountry,
  languages,
  showLanguages,
  language,
  onLanguage,
}: {
  query: string
  onQuery: (value: string) => void
  kinds: {value: PublicationKind; label: string}[]
  kind: string
  onKind: (value: string) => void
  countries: Option[]
  country: string
  onCountry: (value: string) => void
  languages: Option[]
  /** Whether the language filter would change anything. */
  showLanguages: boolean
  language: string
  onLanguage: (value: string) => void
}) {
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  return (
    <View
      style={[gtMobile ? [a.flex_row, a.align_center] : a.flex_col, a.gap_sm]}>
      <View style={[gtMobile ? {flex: 1, maxWidth: 420} : a.w_full]}>
        <SearchInput
          testID="allPublicationsSearch"
          label={l`Search publications`}
          placeholder={l`Search publications`}
          value={query}
          onChangeText={onQuery}
          onClearText={() => onQuery('')}
        />
      </View>
      <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
        {kinds.length > 1 && (
          <FilterSelect
            label={l`Filter by kind`}
            allLabel={l`All kinds`}
            items={kinds}
            value={kind}
            onChange={onKind}
          />
        )}
        {countries.length > 1 && (
          <FilterSelect
            label={l`Filter by country`}
            allLabel={l`All countries`}
            items={countries}
            value={country}
            onChange={onCountry}
          />
        )}
        {showLanguages && (
          <FilterSelect
            label={l`Filter by language`}
            allLabel={l`All languages`}
            items={[{value: YOURS, label: l`Your languages`}, ...languages]}
            value={language}
            onChange={onLanguage}
          />
        )}
      </View>
    </View>
  )
}
