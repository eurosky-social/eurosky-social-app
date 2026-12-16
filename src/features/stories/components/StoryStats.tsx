import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {codeToLanguageName} from '#/locale/helpers'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {OutletLogo, useFollowedOutlets} from '#/components/news/OutletLogo'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {type DutchArticle} from '#/features/news/dutch/types'
import {useListFormat} from '#/features/newsPreferences/names'
import {breakdown, outletsForFigures, uniqueArticles} from '../coverage'
import {type TimelineDay} from '../storyPage'
import {StoryTimeline} from './StoryTimeline'

/** Outlet logos shown before "+N more". */
const LOGOS_SHOWN = 8
/** Countries named before "+N more". */
const COUNTRIES_SHOWN = 8
/** Languages named in the summary; more than this are counted instead. */
const LANGUAGES_NAMED = 3

/** A country's name in the app's language, else its code. */
export function regionName(code: string, locale: string) {
  try {
    if (Intl.DisplayNames) {
      const name = new Intl.DisplayNames([locale], {type: 'region'}).of(
        code.toUpperCase(),
      )
      if (name) return name
    }
  } catch {
    // An unknown code: fall back to the code itself.
  }
  return code.toUpperCase()
}

/**
 * How widely the story is covered, at a glance, in a card under the summary:
 * a sentence with its outlets and countries, the countries by articles, the
 * articles day by day, and the outlets' logos. A static summary: nothing in
 * it is a link or a filter.
 *
 * Every figure counts only the articles the reader can read, so the box never
 * points at coverage they can't open (the strict language filter).
 */
export function StoryStats({
  articles,
  timeline,
}: {
  /** The articles the reader can read: every figure counts only these. */
  articles: readonly DutchArticle[]
  /** Those articles day by day: `storyTimeline` of the readable story. */
  timeline: TimelineDay[]
}) {
  const t = useTheme()
  const surfaces = useNewsSurfaces()
  const {gtMobile} = useBreakpoints()
  const {t: l, i18n} = useLingui()
  const listFormat = useListFormat()
  const followed = useFollowedOutlets()

  const readable = uniqueArticles(articles)
  if (readable.length === 0) return null

  const outlets = outletsForFigures(readable, did => followed.has(did))
  const countries = breakdown(readable, 'country')
  const languages = breakdown(readable, 'language').map(row => row.code)
  const earliest = Math.min(
    ...readable
      .map(article => new Date(article.publishedAt).getTime())
      .filter(time => !Number.isNaN(time)),
  )
  const since = Number.isFinite(earliest)
    ? i18n.date(new Date(earliest), {day: 'numeric', month: 'short'})
    : null

  /* Nested text starts from the default size, so the figures repeat it. */
  const sentenceSize = gtMobile ? a.text_2xl : a.text_xl
  const figure = [sentenceSize, a.font_bold, {color: t.palette.primary_600}]
  const outletsText = l`${plural(outlets.length, {one: '# outlet', other: '# outlets'})}`
  const countriesText = l`${plural(countries.length, {one: '# country', other: '# countries'})}`
  const onlyCountry =
    countries.length === 1 ? regionName(countries[0].code, i18n.locale) : null

  const articlesText = l`${plural(readable.length, {one: '# article', other: '# articles'})}`
  const languagesText =
    languages.length === 0
      ? null
      : languages.length <= LANGUAGES_NAMED
        ? listFormat(
            languages.map(code => codeToLanguageName(code, i18n.locale)),
          )
        : l`${plural(languages.length, {one: '# language', other: '# languages'})}`
  const detail = languagesText
    ? since
      ? l({
          message: `${articlesText} in ${languagesText}, since ${since}`,
          comment:
            'Under a story’s coverage summary, e.g. 26 articles in German, since 8 Dec',
        })
      : l`${articlesText} in ${languagesText}`
    : since
      ? l`${articlesText}, since ${since}`
      : articlesText

  const shownCountries = countries.slice(0, COUNTRIES_SHOWN)
  const shownOutlets = outlets.slice(0, LOGOS_SHOWN)
  const name = (group: (typeof outlets)[number]) =>
    group.outlet?.name ?? l`Unknown outlet`
  const followedNames = outlets
    .filter(group => !!group.outlet?.did && followed.has(group.outlet.did))
    .slice(0, 3)
    .map(name)
  const outletsNote =
    followedNames.length > 0
      ? l({
          message: `Including ${listFormat(followedNames)}, which you follow`,
          comment: 'Under a story’s outlet logos: outlets the reader follows',
        })
      : outlets.length <= 3
        ? listFormat(outlets.map(name))
        : l({
            message: `Including ${listFormat(outlets.slice(0, 3).map(name))}`,
            comment: 'Under a story’s outlet logos: the first few outlets',
          })
  const logoSize = gtMobile ? 36 : 32

  return (
    <View
      testID="storyStats"
      style={[
        a.gap_xl,
        gtMobile ? a.p_xl : a.p_lg,
        {borderRadius: 14, backgroundColor: surfaces.card},
      ]}>
      <View style={[a.gap_xs]}>
        <Text style={[sentenceSize, a.font_bold, a.leading_snug, t.atoms.text]}>
          {countries.length === 0 ? (
            <Trans>
              Covered by <Text style={figure}>{outletsText}</Text>
            </Trans>
          ) : onlyCountry ? (
            <Trans>
              Covered by <Text style={figure}>{outletsText}</Text> in{' '}
              <Text style={figure}>{onlyCountry}</Text>
            </Trans>
          ) : (
            <Trans>
              Covered by <Text style={figure}>{outletsText}</Text> in{' '}
              <Text style={figure}>{countriesText}</Text>
            </Trans>
          )}
        </Text>
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {detail}
        </Text>
      </View>

      {countries.length > 1 && (
        <View
          testID="storyStatsCountries"
          style={[a.flex_row, a.flex_wrap, a.gap_md, {rowGap: 4}]}>
          {shownCountries.map(row => (
            <Text key={row.code} style={[a.text_md, a.leading_snug]}>
              <Text emoji style={[a.text_md, a.font_semi_bold, t.atoms.text]}>
                {regionName(row.code, i18n.locale)}
              </Text>{' '}
              <Text
                style={[
                  a.text_md,
                  t.atoms.text_contrast_medium,
                  {fontVariant: ['tabular-nums']},
                ]}>
                {i18n.number(row.articles)}
              </Text>
            </Text>
          ))}
          {countries.length > COUNTRIES_SHOWN && (
            <Text
              style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
              {l`+${countries.length - COUNTRIES_SHOWN} more`}
            </Text>
          )}
        </View>
      )}

      <StoryTimeline days={timeline} />

      <View style={[a.gap_sm]}>
        <View
          testID="storyStatsOutlets"
          accessible
          accessibilityLabel={l`Outlets covering it include ${listFormat(shownOutlets.map(name))}`}
          accessibilityHint=""
          style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_xs]}>
          {shownOutlets.map(group => (
            <OutletLogo key={group.key} outlet={group.outlet} size={logoSize} />
          ))}
          {outlets.length > LOGOS_SHOWN && (
            <Text
              style={[
                a.pl_xs,
                a.text_sm,
                a.font_semi_bold,
                t.atoms.text_contrast_medium,
              ]}>
              {l`+${outlets.length - LOGOS_SHOWN} more`}
            </Text>
          )}
        </View>
        <Text
          emoji
          style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {outletsNote}
        </Text>
      </View>
    </View>
  )
}
