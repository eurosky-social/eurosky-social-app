import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {type NewsInterest} from '#/features/newsFeed/state/prefs'
import {useThemeName} from '../dutch/queries'
import {SUB_LOCATIONS} from './interests'

/**
 * What an interest's tab is called: its places (e.g. “Belgium · Utrecht”), or
 * for one from everywhere, its topics, or else “Everywhere”.
 */
export function useInterestTitle(): (interest: NewsInterest) => string {
  const partsOf = useInterestTitleParts()
  return interest => partsOf(interest).join(' · ')
}

/** How many of an interest's places or topics its short title names. */
const SHORT_TITLE_PARTS = 2

/**
 * An interest's title cut to its first few places or topics and how many more
 * there are (e.g. “Technology · Science +6 more”), for a pill that has to stay
 * compact.
 */
export function useShortInterestTitle(): (interest: NewsInterest) => string {
  const partsOf = useInterestTitleParts()
  return interest => {
    const parts = partsOf(interest)
    const shown = parts.slice(0, SHORT_TITLE_PARTS).join(' · ')
    const more = parts.length - SHORT_TITLE_PARTS
    if (more <= 0) return shown
    return `${shown} ${plural(more, {one: '+# more', other: '+# more'})}`
  }
}

/** The places, else the topics, an interest's title is made of. */
function useInterestTitleParts(): (interest: NewsInterest) => string[] {
  const {t: l, i18n} = useLingui()
  const themeName = useThemeName()
  const subLocationNames = new Map(
    Object.values(SUB_LOCATIONS)
      .flat()
      .map(region => [region.id, region.label]),
  )

  return interest => {
    /* A country narrowed to its sub-locations is named by those instead. */
    const places = [
      ...interest.countries
        .filter(
          country =>
            !interest.subLocations.some(id =>
              SUB_LOCATIONS[country]?.some(region => region.id === id),
            ),
        )
        .map(country => countryName(country, i18n.locale)),
      ...interest.subLocations.map(id => subLocationNames.get(id) ?? id),
    ]
    if (places.length > 0) return places
    const topics = interest.themes.map(themeName)
    return topics.length > 0 ? topics : [l`Everywhere`]
  }
}

/**
 * The line under an interest's title: its topics, or “All topics”. An
 * interest from everywhere is already titled by its topics, so it says where
 * instead of repeating them.
 */
export function useInterestSubtitle(): (interest: NewsInterest) => string {
  const {t: l} = useLingui()
  const themeName = useThemeName()

  return interest => {
    const titledByTopics =
      interest.countries.length === 0 &&
      interest.subLocations.length === 0 &&
      interest.themes.length > 0
    if (titledByTopics) return l`Everywhere`
    return interest.themes.length > 0
      ? interest.themes.map(themeName).join(' · ')
      : l`All topics`
  }
}

/** A country's name in the app's language, or its code where unavailable. */
export function countryName(code: string, locale: string): string {
  try {
    if (Intl.DisplayNames) {
      const name = new Intl.DisplayNames([locale], {type: 'region'}).of(
        code.toUpperCase(),
      )
      if (name) return name
    }
  } catch {}
  return code.toUpperCase()
}
