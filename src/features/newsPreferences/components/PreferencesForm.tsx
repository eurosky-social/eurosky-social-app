import {useEffect} from 'react'
import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {deviceLocales} from '#/locale/deviceLocales'
import {useLanguagePrefs} from '#/state/preferences/languages'
import {
  PublisherCover,
  usePublicationProfiles,
} from '#/screens/Publisher/components/covers'
import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {useDutchThemesQuery} from '#/features/news/dutch/queries'
import {useNewsLocation} from '#/features/newsLocation'
import {LocationBlock} from '#/features/newsLocation/components/LocationBlock'
import {usePublisherRegistry} from '#/features/publishers/registry'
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
import {ModerationQuestion} from './ModerationQuestion'
import {QuestionCard, SubLabelText, SuggestChip, ToggleChip} from './parts'
import {usePlaceKind, usePlaceSearch} from './PlacePickers'
import {TagInput} from './TagInput'

/** Publishers loaded per row before ranking by followers. */
const CANDIDATES = 25

/** Which questions the reader has answered, for marks and the progress. */
export type Answered = {
  places: boolean
  languages: boolean
  topics: boolean
  publishers: boolean
}

/**
 * Every news preference as a column of questions: the reader's location,
 * the places they want news from, news languages and topics. Onboarding,
 * the “What's in your Today” sheet and Edit News Preferences all show this.
 * Each change saves at once and is described to `onAnnounce`, so the page
 * can say what it did to Today.
 */
export function PreferencesForm({
  preferences,
  update,
  answered,
  onAnnounce,
  moderation = false,
}: {
  preferences: NewsPreferences
  update: (change: Partial<NewsPreferences>) => void
  answered?: Partial<Answered>
  onAnnounce?: (message: string) => void
  /** Ends with Moderation, the reader's muted and blocked accounts. */
  moderation?: boolean
}) {
  const t = useTheme()
  const announce = onAnnounce ?? (() => {})
  const questions = [
    <LocationBlock key="location" announce={announce} />,
    <PlacesQuestion
      key="places"
      plain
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
    ...(moderation ? [<ModerationQuestion key="moderation" plain />] : []),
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

/**
 * The country of the device's region setting, as a guess to suggest when
 * the reader has not shared their location. Never from the network.
 */
export function regionCountry(): string | undefined {
  const code = deviceLocales
    .find(locale => !!locale.regionCode)
    ?.regionCode?.toLowerCase()
  return code && isCountry(code) ? code : undefined
}

export function PlacesQuestion({
  preferences,
  update,
  answered,
  announce,
  bare,
  plain,
}: QuestionProps) {
  const {t: l} = useLingui()
  const {placeName, placeIcon} = usePlaceNames()
  const searchAll = usePlaceSearch('places')
  const kindOf = usePlaceKind()
  /*
   * The shared location's country comes first among the suggestions, marked
   * as the reader's location; otherwise the device's region is a guess.
   */
  const {country: here} = useNewsLocation()
  const {places} = preferences
  const add = (id: string) => {
    if (places.includes(id)) return
    update({places: [...places, id]})
    announce(l`${placeName(id)} added to your news`)
  }
  const remove = (id: string) => {
    update({places: places.filter(p => p !== id)})
    announce(l`${placeName(id)} taken out of your news`)
  }
  const suggestions = suggestPlaces({places, here: here ?? regionCountry()})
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
                detail={id === here ? l`Your location` : undefined}
                spokenLabel={
                  id === here
                    ? l`Add ${placeName(id)}, your location`
                    : l`Add ${placeName(id)}`
                }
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
  const {languages, places} = preferences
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
  const suggestions = suggestLanguages({places, languages, own})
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
        <View style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
          {themes.map(theme => {
            const selected = topics.includes(theme.slug)
            return (
              <ToggleChip
                key={theme.slug}
                testID={`newsPrefs-topic-${theme.slug}`}
                icon={topicIcon(theme)}
                label={theme.name}
                selected={selected}
                hint={
                  selected
                    ? l`Takes this section out of your news`
                    : l`Adds a section for this topic to your news`
                }
                onPress={() => toggle(theme.slug, theme.name)}
              />
            )
          })}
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

function EmptyLineText({children}: {children: string}) {
  const t = useTheme()
  return (
    <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{children}</Text>
  )
}
