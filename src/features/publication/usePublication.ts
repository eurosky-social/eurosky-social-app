import {
  useLanguagePrefs,
  useLanguagePrefsApi,
} from '#/state/preferences/languages'
import {useSession} from '#/state/session'
import {useDutchOutletQuery} from '#/features/news/dutch/queries'
import {
  makeDefaultNewsFeedPrefs,
  useNewsFeedPrefsMutation,
  useNewsFeedPrefsQuery,
} from '#/features/newsFeed/state/prefs'
import {useNewsPreferences} from '#/features/newsPreferences'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {isReadable, readerLanguages} from '#/features/stories/language'
import {usePublicationProfile} from './queries'

/** The address of a publication's page, or of one of its sub-pages. */
export function publicationHref(
  id: string,
  page?: 'about' | 'articles' | 'stories' | 'videos' | 'people',
) {
  const base = `/publisher/${encodeURIComponent(id)}`
  return page ? `${base}/${page}` : base
}

/** The address of a publication's page for one of its topics. */
export function publicationTopicHref(id: string, topic: string) {
  return `${publicationHref(id)}/topic/${encodeURIComponent(topic)}`
}

/**
 * Everything a publication's pages know about it from `ref`, its slug or
 * DID: the registry's entry (kept on the device), the news service's detail
 * (its domains and accounts), its Bluesky profile (kept too), and whether the
 * reader reads its language and has hidden it.
 */
export function usePublication(ref: string | undefined) {
  const registry = usePublisherRegistry()
  const publisher = registry.find(ref) ?? registry.findByDid(ref)
  const outlet = useDutchOutletQuery({ref: publisher?.id, enabled: !!publisher})
  const profile = usePublicationProfile(publisher?.did)
  const languages = useNewsLanguages()
  /* Unknown is readable: the page has nothing to offer instead. */
  const readable =
    !publisher?.language || isReadable(publisher.language, languages)
  const hidden = useHiddenPublication(publisher?.did)
  return {
    publisher,
    /** The registry is still on its first read: the title may yet turn up. */
    pending: registry.pending,
    outlet: outlet.outlet ?? undefined,
    ...profile,
    languages,
    readable,
    hidden,
  }
}

/**
 * Whether the reader hid a publication from their news, and the way to
 * change it: the same setting as unticking it in Mu Social's news tab
 * (`excludedDids`), so the two apps agree.
 */
export function useHiddenPublication(did: string | undefined) {
  const {hasSession} = useSession()
  const {data} = useNewsFeedPrefsQuery()
  const {mutate} = useNewsFeedPrefsMutation()
  const excluded = data?.excludedDids ?? []
  const hidden = !!did && excluded.includes(did)
  const set = (hide: boolean) => {
    if (!did) return
    const current = data ?? makeDefaultNewsFeedPrefs()
    mutate({
      ...current,
      excludedDids: hide
        ? [...new Set([...current.excludedDids, did])]
        : current.excludedDids.filter(other => other !== did),
    })
  }
  return {hidden, canHide: hasSession && !!did, set}
}

/**
 * Adds a language to the reader's news languages: to their news settings
 * once they ran setup, else to the Bluesky content languages the news app
 * reads until then.
 */
export function useAddNewsLanguage() {
  const {preferences, update} = useNewsPreferences()
  const languages = useNewsLanguages()
  const {contentLanguages} = useLanguagePrefs()
  const {setContentLanguages} = useLanguagePrefsApi()
  return (language: string) => {
    const code = readerLanguages([language])[0] ?? language
    if (preferences.onboarded) {
      const current = preferences.languages.length
        ? preferences.languages
        : languages
      update({languages: [...new Set([...current, code])]})
    } else {
      setContentLanguages([...new Set([...contentLanguages, code])])
    }
  }
}
