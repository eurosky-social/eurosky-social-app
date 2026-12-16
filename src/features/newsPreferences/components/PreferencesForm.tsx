import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {useLanguagePrefs} from '#/state/preferences/languages'
import {
  PublisherCover,
  usePublicationProfiles,
} from '#/screens/Publisher/components/covers'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Check_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {PinLocation_Stroke2_Corner0_Rounded as PinLocation} from '#/components/icons/PinLocation'
import {PlusLarge_Stroke2_Corner0_Rounded as Plus} from '#/components/icons/Plus'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {IS_WEB} from '#/env'
import {useDutchThemesQuery} from '#/features/news/dutch/queries'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {useGeolocation} from '#/geolocation'
import {locateCountry, type LocateResult} from '../locate'
import {usePlaceNames} from '../names'
import {
  isCountry,
  searchLanguages,
  suggestLanguages,
  suggestPlaces,
} from '../places'
import {suggestPublishers} from '../suggest'
import {topicIcon} from '../topicIcons'
import {type NewsPreferences} from '../types'
import {HoverPressable, QuestionCard, SubLabelText, SuggestChip} from './parts'
import {usePlaceKind, usePlaceSearch} from './PlacePickers'
import {TagInput} from './TagInput'

/** Publishers loaded per row before ranking by followers. */
const CANDIDATES = 25

/** Which questions the reader has answered, for marks and the progress. */
export type Answered = {
  home: boolean
  places: boolean
  languages: boolean
  topics: boolean
  publishers: boolean
}

/**
 * Every news preference as a column of questions: where you live, other
 * places, news languages, topics and publications. Onboarding,
 * the “What's in your Today” sheet and Settings all show this. Each change
 * saves at once and is described to `onAnnounce`, so the page can say what
 * it did to Today.
 */
export function PreferencesForm({
  preferences,
  update,
  answered,
  onAnnounce,
}: {
  preferences: NewsPreferences
  update: (change: Partial<NewsPreferences>) => void
  answered?: Partial<Answered>
  onAnnounce?: (message: string) => void
}) {
  const t = useTheme()
  const announce = onAnnounce ?? (() => {})
  const questions = [
    <HomeQuestion
      key="home"
      plain
      preferences={preferences}
      update={update}
      answered={answered?.home}
      announce={announce}
    />,
    <PlacesQuestion
      key="places"
      plain
      locate={false}
      preferences={preferences}
      update={update}
      answered={answered?.places}
      announce={announce}
    />,
    <LanguagesQuestion
      key="languages"
      plain
      preferences={preferences}
      update={update}
      answered={answered?.languages}
      announce={announce}
    />,
    <TopicsQuestion
      key="topics"
      plain
      preferences={preferences}
      update={update}
      answered={answered?.topics}
      announce={announce}
    />,
  ]
  return (
    <View>
      {questions.map((question, i) => (
        <View
          key={question.key}
          style={[
            a.py_xl,
            i > 0 && [a.border_t, {borderColor: t.palette.contrast_100}],
          ]}>
          {question}
        </View>
      ))}
    </View>
  )
}

type QuestionProps = {
  preferences: NewsPreferences
  update: (change: Partial<NewsPreferences>) => void
  answered?: boolean
  announce: (message: string) => void
  /** Without the card and its heading, for a page that has its own. */
  bare?: boolean
  /** No card around it, for a form that lists questions close together. */
  plain?: boolean
}

/** The country the device or network says the reader is in, if we know one. */
export function useDeviceCountry() {
  const geo = useGeolocation()
  const code = geo.countryCode?.toLowerCase()
  return code && isCountry(code) ? code : undefined
}

export function HomeQuestion({
  preferences,
  update,
  answered,
  announce,
  bare,
  plain,
}: QuestionProps) {
  const {t: l} = useLingui()
  const {placeName, placeIcon} = usePlaceNames()
  const searchCountries = usePlaceSearch('home')
  const home = preferences.home
  const choose = (id: string) => {
    update({home: id, places: preferences.places.filter(p => p !== id)})
    announce(l`${placeName(id)} gets a section of its own`)
  }
  const clear = () => {
    if (!home) return
    update({home: undefined})
    announce(l`${placeName(home)} taken out of your news`)
  }
  return (
    <QuestionCard
      testID="newsPrefs-home"
      title={l`Where do you live?`}
      hint={l`Your country gets a section of its own, and its biggest stories can reach your top stories.`}
      answered={answered}
      bare={bare}
      plain={plain}>
      <TagInput
        testID="newsPrefs-home-input"
        tags={home ? [home] : []}
        search={searchCountries}
        labelOf={placeName}
        iconOf={placeIcon}
        onPick={choose}
        onRemove={clear}
        label={l`Your country`}
        placeholder={
          home ? l`Type to change your country` : l`Find your country`
        }
        noMatch={l`No country matches that.`}
      />
      {!home && <LocationSuggestion onPick={choose} />}
    </QuestionCard>
  )
}

/**
 * Suggests a country from where the device is. Nothing is asked until the
 * reader presses the button, and then the browser or OS asks for permission.
 */
function LocationSuggestion({
  onPick,
  chosen = [],
}: {
  onPick: (id: string) => void
  /** Places already chosen: a found one among them needs no suggestion. */
  chosen?: readonly string[]
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const {placeName, placeIcon} = usePlaceNames()
  const [state, setState] = useState<
    {status: 'idle'} | {status: 'locating'} | LocateResult
  >({status: 'idle'})
  const locate = async () => {
    setState({status: 'locating'})
    setState(await locateCountry())
  }
  if (state.status === 'found') {
    const id = state.country
    if (chosen.includes(id)) return null
    return (
      <View style={[a.gap_sm]}>
        <SubLabelText>{l`Near you`}</SubLabelText>
        <View style={[a.flex_row]}>
          <SuggestChip
            testID="newsPrefs-home-nearby"
            icon={placeIcon(id)}
            label={placeName(id)}
            spokenLabel={l`Add ${placeName(id)}`}
            onPress={() => onPick(id)}
          />
        </View>
      </View>
    )
  }
  const note =
    state.status === 'denied'
      ? l`Location isn’t allowed, so search for your country instead.`
      : state.status === 'unknown'
        ? l`We couldn’t tell your country from your location. Search for it instead.`
        : IS_WEB
          ? l`Your browser asks first. Your location stays on this device.`
          : l`Your phone asks first. Your location stays on this device.`
  return (
    <View style={[a.gap_sm, a.align_start]}>
      <Button
        testID="newsPrefs-home-locate"
        label={l`Suggest my country from my location`}
        size="large"
        color="secondary"
        variant="outline"
        disabled={state.status === 'locating'}
        onPress={() => void locate()}>
        <ButtonIcon icon={PinLocation} />
        <ButtonText>
          {state.status === 'locating'
            ? l`Finding your country…`
            : l`Use my location`}
        </ButtonText>
      </Button>
      <Text
        accessibilityLiveRegion="polite"
        style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
        {note}
      </Text>
    </View>
  )
}

export function PlacesQuestion({
  preferences,
  update,
  answered,
  announce,
  bare,
  plain,
  locate = true,
}: QuestionProps & {
  /** Offer “Use my location”. Off where another question already does. */
  locate?: boolean
}) {
  const {t: l} = useLingui()
  const {placeName, placeIcon} = usePlaceNames()
  const searchAll = usePlaceSearch('places')
  const kindOf = usePlaceKind()
  const device = useDeviceCountry()
  const {places, home} = preferences
  const add = (id: string) => {
    if (places.includes(id)) return
    update({places: [...places, id]})
    announce(l`${placeName(id)} added to your news`)
  }
  const remove = (id: string) => {
    update({places: places.filter(p => p !== id)})
    announce(l`${placeName(id)} taken out of your news`)
  }
  const suggestions = suggestPlaces({home, places, fallbackHome: device})
  return (
    <QuestionCard
      testID="newsPrefs-places"
      title={l`Where do you want news from?`}
      hint={l`We’ll show you news and publications from these places.`}
      answered={answered}
      bare={bare}
      plain={plain}>
      <TagInput
        testID="newsPrefs-places-input"
        tags={places}
        search={searchAll}
        labelOf={placeName}
        iconOf={placeIcon}
        metaOf={kindOf}
        onPick={add}
        onRemove={remove}
        label={l`Places you follow`}
        placeholder={l`Search continents and countries`}
        noMatch={l`No match. States and cities are coming later.`}
      />
      {locate && <LocationSuggestion onPick={add} chosen={places} />}
      {suggestions.length > 0 && (
        <View style={[a.gap_sm]}>
          <SubLabelText>
            {l({message: 'Suggested', context: 'places'})}
          </SubLabelText>
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            {suggestions.map(id => (
              <SuggestChip
                key={id}
                testID={`newsPrefs-suggest-place-${id}`}
                icon={placeIcon(id)}
                label={placeName(id)}
                spokenLabel={l`Add ${placeName(id)}`}
                onPress={() => add(id)}
              />
            ))}
          </View>
        </View>
      )}
    </QuestionCard>
  )
}

/**
 * The languages the reader already uses: the app's, then those they read on
 * Bluesky, then English, which most readers in Europe read too. Offered as
 * suggestions, and used for publications until the reader chooses.
 */
export function useOwnLanguages(): string[] {
  const {i18n} = useLingui()
  const {contentLanguages} = useLanguagePrefs()
  const primary = (code: string) => code.split(/[-_]/)[0].toLowerCase()
  return [...new Set([i18n.locale, ...contentLanguages, 'en'].map(primary))]
}

export function LanguagesQuestion({
  preferences,
  update,
  answered,
  announce,
  bare,
  plain,
}: QuestionProps) {
  const {t: l} = useLingui()
  const {placeName, languageName, ownLanguageName} = usePlaceNames()
  const {languages, home, places} = preferences
  const add = (code: string) => {
    if (languages.includes(code)) return
    update({languages: [...languages, code]})
    announce(l`Your news now includes ${languageName(code)}`)
  }
  const remove = (code: string) => {
    update({languages: languages.filter(c => c !== code)})
    announce(l`No more news in ${languageName(code)}`)
  }
  const own = useOwnLanguages()
  const suggestions = suggestLanguages({home, places, languages, own})
  return (
    <QuestionCard
      testID="newsPrefs-languages"
      title={l`In which languages do you read the news?`}
      hint={l`We only show stories and publications in languages you read.`}
      answered={answered}
      bare={bare}
      plain={plain}>
      <TagInput
        testID="newsPrefs-languages-input"
        tags={languages}
        search={query =>
          searchLanguages(query, {
            nameOf: languageName,
            ownNameOf: ownLanguageName,
          })
        }
        labelOf={languageName}
        onPick={add}
        onRemove={remove}
        label={l`Languages you read`}
        placeholder={l`Add a language`}
        noMatch={l`No language matches that.`}
      />
      {suggestions.length > 0 && (
        <View style={[a.gap_sm]}>
          <SubLabelText>
            {l({message: 'Suggested', context: 'languages'})}
          </SubLabelText>
          <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
            {suggestions.map(({language, from}) => (
              <SuggestChip
                key={language}
                testID={`newsPrefs-suggest-language-${language}`}
                label={languageName(language)}
                detail={from && isCountry(from) ? placeName(from) : undefined}
                spokenLabel={l`Add ${languageName(language)}`}
                onPress={() => add(language)}
              />
            ))}
          </View>
        </View>
      )}
    </QuestionCard>
  )
}

export function TopicsQuestion({
  preferences,
  update,
  answered,
  announce,
  bare,
  plain,
}: QuestionProps) {
  const {t: l, i18n} = useLingui()
  const {themes: unsorted, isLoading} = useDutchThemesQuery()
  /* A to Z in the reader's language, so the list never reshuffles. */
  const themes = [...unsorted].sort((x, y) =>
    x.name.localeCompare(y.name, i18n.locale),
  )
  const {topics} = preferences
  const toggle = (slug: string, name: string) => {
    const on = !topics.includes(slug)
    update({topics: on ? [...topics, slug] : topics.filter(s => s !== slug)})
    announce(
      on ? l`More ${name} in your news` : l`${name} taken out of your news`,
    )
  }
  return (
    <QuestionCard
      testID="newsPrefs-topics"
      title={l`Which news topics interest you?`}
      hint={l`Your news always opens with the top stories. Each topic you pick adds a section for it.`}
      answered={answered}
      bare={bare}
      plain={plain}>
      {isLoading ? (
        <EmptyLineText>{l`Loading topics…`}</EmptyLineText>
      ) : themes.length === 0 ? (
        <EmptyLineText>{l`Topics are not available right now.`}</EmptyLineText>
      ) : (
        <View style={[a.gap_xs]}>
          {themes.map(theme => (
            <TopicRow
              key={theme.slug}
              testID={`newsPrefs-topic-${theme.slug}`}
              theme={theme}
              selected={topics.includes(theme.slug)}
              onPress={() => toggle(theme.slug, theme.name)}
            />
          ))}
        </View>
      )}
    </QuestionCard>
  )
}

/**
 * The publications to suggest for these preferences, with their profiles,
 * and which of them the reader follows. Shared by the publications page and
 * the setup checklist, so the count is right before the page is opened.
 */
export function usePublisherSuggestions(
  preferences: QuestionProps['preferences'],
) {
  const {publishers} = usePublisherRegistry()
  const own = useOwnLanguages()
  const input = {
    publishers,
    home: preferences.home,
    places: preferences.places,
    /* Until the reader picks languages, go by the ones they already use. */
    languages: preferences.languages.length ? preferences.languages : own,
    topics: preferences.topics,
  }
  /* Rank without followers first, to know whose profiles to load. */
  const candidates = suggestPublishers({
    ...input,
    followers: new Map(),
    max: CANDIDATES,
  })
  const pool = [...candidates.local, ...candidates.wide]
  const batches = [
    candidates.local.map(p => p.did),
    candidates.wide.map(p => p.did),
  ].filter(batch => batch.length > 0)
  const {opts, profileByDid, visible, followers, followed} =
    usePublicationProfiles(pool, batches)
  const visibleDids = new Set(visible.map(p => p.did))
  const {local, wide} = suggestPublishers({
    ...input,
    publishers: visible,
    followers,
  })

  const shown = [...local, ...wide]
  const key = shown
    .filter(p => followed.has(p.did))
    .map(p => p.did)
    .join(',')
  return {
    opts,
    profileByDid,
    visibleDids,
    local,
    wide,
    key,
    follows: key ? key.split(',').length : 0,
  }
}

export function PublishersQuestion({
  preferences,
  answered,
  onFollowsChange,
  bare,
}: {
  preferences: NewsPreferences
  bare?: boolean
  answered?: boolean
  onFollowsChange?: (count: number) => void
}) {
  const {t: l} = useLingui()
  const {opts, profileByDid, visibleDids, local, wide, key} =
    usePublisherSuggestions(preferences)
  useEffect(() => {
    onFollowsChange?.(key ? key.split(',').length : 0)
    // Only when the set of follows changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const row = (
    title: string,
    note: string,
    list: typeof local,
    testID: string,
  ) =>
    list.length === 0 ? null : (
      <View style={[a.gap_sm]} testID={testID}>
        <View style={[a.gap_2xs]}>
          <Text style={[a.text_md, a.font_bold]}>{title}</Text>
          <SubLabelText>{note}</SubLabelText>
        </View>
        {/* Wraps onto more lines rather than running off the side. */}
        <View style={[a.flex_row, a.flex_wrap, a.gap_md, a.py_xs]}>
          {list
            .filter(p => visibleDids.has(p.did))
            .map(publisher => (
              <View key={publisher.id} style={{width: 156}}>
                <PublisherCover
                  publisher={publisher}
                  size="medium"
                  profile={profileByDid.get(publisher.did)}
                  opts={opts}
                  linked={false}
                />
              </View>
            ))}
        </View>
      </View>
    )

  return (
    <QuestionCard
      testID="newsPrefs-publishers"
      title={l`Publications for you`}
      hint={l`Stories from publications you follow come first in each section. Local and specialist newsrooms are listed first.`}
      answered={answered}
      bare={bare}>
      {local.length === 0 && wide.length === 0 ? (
        <EmptyLineText>
          {l`Add a place or a language to see publications.`}
        </EmptyLineText>
      ) : (
        <>
          {row(
            l`Local and specialist`,
            l`Close to your places and interests`,
            local,
            'newsPrefs-publishers-local',
          )}
          {row(
            l`Widely read`,
            l`Known across your countries and Europe`,
            wide,
            'newsPrefs-publishers-wide',
          )}
        </>
      )}
    </QuestionCard>
  )
}

/** One topic as a row in a list: icon, name, and whether it is in. */
function TopicRow({
  theme,
  selected,
  onPress,
  testID,
}: {
  theme: {slug: string; name: string; description: string | null}
  selected: boolean
  onPress: () => void
  testID?: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const Icon = topicIcon(theme)
  return (
    <HoverPressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityState={{checked: selected}}
      accessibilityLabel={theme.name}
      accessibilityHint={
        selected
          ? l`Takes this section out of your news`
          : l`Adds a section for this topic to your news`
      }
      onPress={onPress}
      style={({hovered}) => [
        a.flex_row,
        a.align_center,
        a.gap_md,
        a.px_md,
        {
          minHeight: 56,
          paddingVertical: 10,
          borderRadius: 14,
          backgroundColor: selected
            ? surfaces.accent.surface
            : hovered
              ? surfaces.rowHover
              : 'transparent',
        },
      ]}>
      <View
        style={[
          a.align_center,
          a.justify_center,
          a.rounded_full,
          {
            width: 36,
            height: 36,
            backgroundColor: selected
              ? t.palette.primary_500
              : surfaces.accent.surface,
          },
        ]}>
        <Icon
          size="md"
          fill={selected ? t.palette.white : t.palette.primary_600}
        />
      </View>
      <View style={[a.flex_1, a.gap_2xs]}>
        <Text
          style={[
            a.text_md,
            a.font_semi_bold,
            {color: selected ? surfaces.accent.headline : t.atoms.text.color},
          ]}>
          {theme.name}
        </Text>
        {theme.description ? (
          <Text
            numberOfLines={1}
            style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {theme.description}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <Check size="md" fill={t.palette.primary_600} />
      ) : (
        <Plus size="md" fill={t.atoms.text_contrast_medium.color} />
      )}
    </HoverPressable>
  )
}

function EmptyLineText({children}: {children: string}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}
