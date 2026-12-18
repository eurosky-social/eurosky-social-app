import {
  byFollowers,
  publicationKind,
  themeShare,
} from '#/features/publishers/publications'
import {type Publisher} from '#/features/publishers/registry'
import {EU, GLOBAL, isCountry} from './places'

/** Publishers each suggestion row holds at most. */
export const MAX_SUGGESTIONS = 10

export type PublisherSuggestions = {
  /**
   * Local, regional, investigative, specialist and magazine titles from the
   * reader's places. Until the registry knows ownership (EUR-803), this
   * cannot claim to be "independent".
   */
  local: Publisher[]
  /** National and international titles, broadcasters and agencies. */
  wide: Publisher[]
}

const primary = (code: string) => code.split(/[-_]/)[0].toLowerCase()

/**
 * Publications to suggest in onboarding, in two rows. Only titles in one of
 * the reader's languages. A title from the reader's first place counts most,
 * then one from another place they follow, then its share of the reader's topics,
 * then its followers. Widely read titles also come from anywhere when the
 * reader follows global news or the EU.
 */
export function suggestPublishers({
  publishers,
  followers,
  places,
  languages,
  topics,
  max = MAX_SUGGESTIONS,
}: {
  publishers: readonly Publisher[]
  followers: ReadonlyMap<string, number>
  places: readonly string[]
  languages: readonly string[]
  topics: readonly string[]
  max?: number
}): PublisherSuggestions {
  const wanted = new Set(languages.map(primary))
  const countries = new Set(places.filter(p => isCountry(p)))
  /* The first country they chose, usually where they live or are from. */
  const first = places.find(p => isCountry(p))
  /* With no places chosen, suggest from anywhere rather than nothing. */
  const anywhere =
    places.length === 0 || places.includes(GLOBAL) || places.includes(EU)
  const ranked = byFollowers(publishers, followers)
  const order = new Map(ranked.map((p, i) => [p.did, i]))
  const score = (p: Publisher) => {
    const country = p.country?.toLowerCase()
    return (
      (country && country === first ? 30 : 0) +
      (country && countries.has(country) ? 15 : 0) +
      (country === EU && places.includes(EU) ? 12 : 0) +
      topics.reduce((sum, topic) => sum + themeShare(p, topic) * 20, 0) -
      (order.get(p.did) ?? 0) / 1000
    )
  }
  const readable = ranked.filter(
    p => !p.language || wanted.has(primary(p.language)),
  )
  const fromPlaces = (p: Publisher) => {
    const country = p.country?.toLowerCase()
    return (
      !!country &&
      (countries.has(country) || (country === EU && places.includes(EU)))
    )
  }
  const isLocal = (p: Publisher) => {
    const kind = publicationKind(p)
    return (
      kind === 'local' ||
      kind === 'investigative' ||
      kind === 'specialist' ||
      kind === 'magazine'
    )
  }
  const sorted = (list: Publisher[]) =>
    list.sort((x, y) => score(y) - score(x)).slice(0, max)
  const local = sorted(readable.filter(p => isLocal(p) && fromPlaces(p)))
  const wide = sorted(
    readable.filter(
      p =>
        !isLocal(p) &&
        (fromPlaces(p) ||
          (anywhere && publicationKind(p) === 'international') ||
          (anywhere && primary(p.language ?? '') === 'en')),
    ),
  )
  return {local, wide}
}
