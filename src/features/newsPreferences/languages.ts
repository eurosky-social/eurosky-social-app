import {deviceLanguageCodes} from '#/locale/deviceLocales'
import {useLanguagePrefs} from '#/state/preferences/languages'
import {readerLanguages} from '#/features/stories/language'
import {useNewsPreferences} from './index'

/**
 * The languages the reader reads news in, as base codes: the ones chosen in
 * onboarding; until then, and when signed out, Bluesky's content languages.
 * Bluesky treats no content languages as "all", which would switch the filter
 * off, so then the app's language and the device's are used. Never empty.
 */
export function useNewsLanguages(): string[] {
  const {preferences} = useNewsPreferences()
  const {contentLanguages, appLanguage} = useLanguagePrefs()
  if (preferences.onboarded && preferences.languages.length > 0) {
    return readerLanguages(preferences.languages)
  }
  const bluesky = readerLanguages(contentLanguages)
  if (bluesky.length > 0) return bluesky
  const fallback = readerLanguages([appLanguage, ...deviceLanguageCodes])
  return fallback.length > 0 ? fallback : ['en']
}
