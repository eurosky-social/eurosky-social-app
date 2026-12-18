import {useLingui} from '@lingui/react/macro'

import {
  type ContinentId,
  COUNTRY_LANGUAGES,
  EU,
  flagOf,
  GLOBAL,
  globeOf,
  placeKind,
} from './places'

function displayName(
  locale: string,
  type: 'region' | 'language',
  code: string,
): string | undefined {
  try {
    if (!Intl.DisplayNames) return undefined
    return new Intl.DisplayNames([locale], {type}).of(
      type === 'region' ? code.toUpperCase() : code,
    )
  } catch {
    return undefined
  }
}

/**
 * The language a country's own name is written in, for countries whose news
 * languages are not listed in COUNTRY_LANGUAGES.
 */
const NAME_LANGUAGE: Record<string, string> = {
  ad: 'ca',
  al: 'sq',
  ba: 'bs',
  by: 'be',
  li: 'de',
  mc: 'fr',
  md: 'ro',
  me: 'sr-Latn',
  mk: 'mk',
  sm: 'it',
  va: 'it',
  xk: 'sq',
  jp: 'ja',
  cn: 'zh',
  tw: 'zh-Hant',
  kr: 'ko',
  in: 'hi',
  ru: 'ru',
  il: 'he',
  sa: 'ar',
  eg: 'ar',
  ae: 'ar',
  ma: 'ar',
  dz: 'ar',
  tn: 'ar',
  ir: 'fa',
  th: 'th',
  vn: 'vi',
  id: 'id',
  my: 'ms',
  ph: 'fil',
  cl: 'es',
  co: 'es',
  pe: 'es',
  ve: 'es',
  uy: 'es',
  py: 'es',
  bo: 'es',
  ec: 'es',
  cu: 'es',
  ge: 'ka',
  am: 'hy',
  az: 'az',
  kz: 'kk',
  et: 'am',
  ke: 'sw',
  tz: 'sw',
}

/** Starts with a capital, in the language's own rules. */
function capitalise(text: string, locale: string) {
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

/**
 * Names for places and languages in the app's language, with flags and globes
 * to show beside them.
 */
export function usePlaceNames() {
  const {t: l, i18n} = useLingui()
  const locale = i18n.locale

  /** The country's name in its main language, so search finds Deutschland. */
  const localPlaceName = (id: string) => {
    const language = COUNTRY_LANGUAGES[id]?.[0] ?? NAME_LANGUAGE[id]
    return language ? displayName(language, 'region', id) : undefined
  }

  const continentName = (id: ContinentId) => {
    switch (id) {
      case 'europe':
        return l({message: 'Europe', context: 'continent'})
      case 'africa':
        return l({message: 'Africa', context: 'continent'})
      case 'asia':
        return l({message: 'Asia', context: 'continent'})
      case 'namerica':
        return l({message: 'North America', context: 'continent'})
      case 'samerica':
        return l({message: 'South America', context: 'continent'})
      case 'oceania':
        return l({message: 'Oceania', context: 'continent'})
    }
  }

  const placeName = (id: string): string => {
    switch (placeKind(id)) {
      case 'global':
        return l({
          message: 'Global news',
          comment: 'A place to follow: news from the whole world',
        })
      case 'union':
        return l`European Union`
      case 'continent':
        return continentName(id.slice(2) as ContinentId)
      case 'country':
        return displayName(locale, 'region', id) ?? id.toUpperCase()
    }
  }

  /** In a sentence: “the Netherlands”, “Germany”. English only needs this. */
  const placeInSentence = (id: string) => {
    const name = placeName(id)
    if (!locale.startsWith('en')) return name
    return ['nl', 'gb', 'us', 'cz', 'ph', 'ae', EU].includes(id)
      ? l({message: `the ${name}`, comment: 'A place name inside a sentence'})
      : name
  }

  const placeIcon = (id: string) =>
    id === GLOBAL || id.startsWith('c:') ? globeOf(id) : flagOf(id)

  /** The language's name in the app's language: Dutch. */
  const languageName = (code: string) =>
    capitalise(displayName(locale, 'language', code) ?? code, locale)

  /** The language's name in itself: Nederlands. */
  const ownLanguageName = (code: string) =>
    capitalise(displayName(code, 'language', code) ?? code, code)

  return {
    placeName,
    placeInSentence,
    localPlaceName,
    placeIcon,
    continentName,
    languageName,
    ownLanguageName,
  }
}

/** “a, b and c” in the app's language. */
export function useListFormat() {
  const {i18n} = useLingui()
  return (items: readonly string[]) => {
    try {
      return new Intl.ListFormat(i18n.locale, {
        style: 'long',
        type: 'conjunction',
      }).format(items)
    } catch {
      return items.join(', ')
    }
  }
}

export {EU, GLOBAL}
