import {type CoverSize} from '#/components/news/section'
import {type Publisher} from './registry'

/**
 * How the Publications page groups publishers into rows. It has two halves,
 * on the same model of the reader's choices as onboarding (EUR-778):
 *
 * - Recommended for you: from the reader's home country, the other
 *   countries they follow, news languages, topics and the publications they
 *   follow.
 * - Popular and trending: the most followed and the busiest today, then the
 *   range of what's there, so readers find kinds of publications and
 *   countries they would not have looked for.
 *
 * Languages are a filter on both halves: a title in a language the reader
 * doesn't read is in no row. Search and the full list still find every title.
 *
 * Publishers are the news service's customers, so nothing here ranks one
 * above another by choice. Every row comes from a fact about the publishers,
 * its title states that fact, and every card in a row is the same size.
 * Within most rows the order turns daily, so no title always leads; the
 * reader's own follows come last, since they know those already.
 */

/**
 * What kind of publication it is, from the news service's free-text kind:
 * the shared model's reach (local, national, international) with the kinds
 * of national titles split out. Independence is not known: the registry has
 * no ownership data (EUR-803).
 */
export type PublicationKind =
  | 'local'
  | 'national'
  | 'international'
  | 'broadcaster'
  | 'investigative'
  | 'magazine'
  | 'specialist'

export const PUBLICATION_KINDS: readonly PublicationKind[] = [
  'local',
  'national',
  'broadcaster',
  'investigative',
  'magazine',
  'specialist',
  'international',
]

/**
 * HOOK(outlets, EUR-803): kind and reach are guessed from the registry's
 * free-text kind. Read `reach` and `ownership` from the outlets API once it
 * has them.
 */
export function publicationKind(publisher: Pick<Publisher, 'kind'>) {
  const kind = publisher.kind?.toLowerCase() ?? ''
  if (/regional|local/.test(kind)) return 'local'
  if (/european|agency|international/.test(kind)) return 'international'
  if (/broadcast/.test(kind)) return 'broadcaster'
  if (/investig|fact/.test(kind)) return 'investigative'
  if (/magazine|weekly/.test(kind)) return 'magazine'
  if (/business|tech|sport|specialist/.test(kind)) return 'specialist'
  return 'national'
}

/** Local, national or international, as onboarding describes publishers. */
export function publicationReach(publisher: Pick<Publisher, 'kind'>) {
  const kind = publicationKind(publisher)
  return kind === 'local' || kind === 'international' ? kind : 'national'
}

export type PublicationGroup =
  | {type: 'home'; country: string}
  /** Titles from every other place the reader follows, in one row. */
  | {type: 'places'}
  | {type: 'topic'; theme: string}
  | {type: 'similar'}
  | {type: 'kind'; kind: Exclude<PublicationKind, 'national' | 'local'>}
  /** Titles in one of the reader's languages, from other countries. */
  | {type: 'readerLanguage'; language: string}
  /** Local and regional titles in the reader's languages, beyond home. */
  | {type: 'localElsewhere'}
  /** Investigative and specialist titles in the reader's languages. */
  | {type: 'niche'}
  | {type: 'mostFollowed'}
  /** Titles in the most current stories. */
  | {type: 'trending'}

export type PublicationSection = {
  key: string
  group: PublicationGroup
  size: CoverSize
  publishers: Publisher[]
}

export type PublicationSections = {
  /** Recommended for you: from the reader's choices. */
  recommended: PublicationSection[]
  /** Popular and trending, then the range of kinds and languages. */
  popular: PublicationSection[]
}

/** A group needs at least this many publishers to be a row. */
export const MIN_SECTION_SIZE = 3
/** The most publishers a row holds before “See all”. */
export const MAX_SECTION_SIZE = 12
const MAX_TOPIC_SECTIONS = 4
const MAX_READER_LANGUAGE_SECTIONS = 2

type Input = {
  publishers: readonly Publisher[]
  /** Followers by DID; unknown until the profiles load. */
  followers: ReadonlyMap<string, number>
  /** DIDs of the publishers the reader follows. */
  followed?: ReadonlySet<string>
  /** The reader's home country (ISO 3166-1 alpha-2), if known. */
  country?: string
  /**
   * Every other country the reader follows (ISO 3166-1 alpha-2), the EU and
   * continents as their countries.
   */
  places?: readonly string[]
  /** The reader's news languages (ISO 639-1), first first. */
  languages?: readonly string[]
  /** The reader's topics (theme slugs), in their order. */
  topics?: readonly string[]
  /** Days since the epoch: turns the order within rows once a day. */
  day?: number
}

/** Most followed first; unknown counts last, in registry order. */
export function byFollowers(
  publishers: readonly Publisher[],
  followers: ReadonlyMap<string, number>,
): Publisher[] {
  return publishers
    .map((publisher, index) => ({publisher, index}))
    .sort((x, y) => {
      const fx = followers.get(x.publisher.did)
      const fy = followers.get(y.publisher.did)
      if (fx === undefined && fy === undefined) return x.index - y.index
      if (fx === undefined) return 1
      if (fy === undefined) return -1
      return fy - fx || x.index - y.index
    })
    .map(entry => entry.publisher)
}

/** Starts the list `day` places along, wrapping round. */
export function rotate<T>(list: readonly T[], day: number): T[] {
  if (list.length === 0) return []
  const offset = ((day % list.length) + list.length) % list.length
  return [...list.slice(offset), ...list.slice(0, offset)]
}

/**
 * One from each country in turn, the reader's own country last, so a row
 * across Europe shows Europe rather than the biggest country's titles.
 */
export function acrossCountries(
  publishers: readonly Publisher[],
  home?: string,
): Publisher[] {
  const byCountry = new Map<string, Publisher[]>()
  for (const publisher of publishers) {
    const country = publisher.country?.toLowerCase() ?? ''
    byCountry.set(country, [...(byCountry.get(country) ?? []), publisher])
  }
  const homeKey = home?.toLowerCase()
  const queues = [...byCountry]
    .sort(([x], [y]) => Number(x === homeKey) - Number(y === homeKey))
    .map(([, queue]) => queue)
  const result: Publisher[] = []
  for (let round = 0; result.length < publishers.length; round++) {
    for (const queue of queues) if (queue[round]) result.push(queue[round])
  }
  return result
}

/** How much of a publisher's current coverage is about `theme`, 0 to 1. */
export function themeShare(publisher: Publisher, theme: string) {
  const counts = Object.values(publisher.themes ?? {})
  const total = counts.reduce((sum, count) => sum + count, 0)
  return total > 0 ? (publisher.themes?.[theme] ?? 0) / total : 0
}

const primary = (code: string) => code.split(/[-_]/)[0].toLowerCase()

export function publicationSections({
  publishers,
  followers,
  followed = new Set(),
  country,
  places = [],
  languages = [],
  topics = [],
  day = 0,
}: Input): PublicationSections {
  const home = country?.toLowerCase()
  const readerLanguages = [...new Set(languages.map(primary))]
  /* A title with no known language stays rather than vanish on a guess. */
  const readable = (p: Publisher) =>
    readerLanguages.length === 0 ||
    !p.language ||
    readerLanguages.includes(primary(p.language))
  const ranked = byFollowers(publishers.filter(readable), followers)
  const writesIn = (p: Publisher, code: string) =>
    !!p.language && primary(p.language) === code
  /*
   * Titles already shown higher up in the same half, and the reader's
   * follows, go to the end of a row: the reader has seen or knows those.
   */
  let shown = new Set<string>()
  const finish = (list: readonly Publisher[]) => {
    const fresh = (p: Publisher) => !followed.has(p.did) && !shown.has(p.did)
    const kept = [...list.filter(fresh), ...list.filter(p => !fresh(p))].slice(
      0,
      MAX_SECTION_SIZE,
    )
    for (const p of kept) shown.add(p.did)
    return kept
  }
  const row = (
    key: string,
    group: PublicationGroup,
    size: CoverSize,
    list: readonly Publisher[],
  ): PublicationSection[] =>
    list.length >= MIN_SECTION_SIZE
      ? [{key, group, size, publishers: finish(list)}]
      : []
  /* Recommended for you */
  /* A country's titles, local and regional first. */
  const fromCountry = (code: string) => {
    const list = rotate(
      ranked.filter(p => p.country?.toLowerCase() === code),
      day,
    )
    return [
      ...list.filter(p => publicationKind(p) === 'local'),
      ...list.filter(p => publicationKind(p) !== 'local'),
    ]
  }
  const homeRow = row(
    `home-${home}`,
    {type: 'home', country: home ?? ''},
    'medium',
    home ? fromCountry(home) : [],
  )
  /* Every other place the reader follows in one row, as Today does. */
  const otherPlaces = new Set(
    places.map(place => place.toLowerCase()).filter(place => place !== home),
  )
  const placesRow = row(
    'places',
    {type: 'places'},
    'small',
    acrossCountries(
      rotate(
        ranked.filter(p => otherPlaces.has(p.country?.toLowerCase() ?? '')),
        day,
      ),
      home,
    ),
  )

  const topicRows = topics.slice(0, MAX_TOPIC_SECTIONS).flatMap(theme =>
    row(
      `topic-${theme}`,
      {type: 'topic', theme},
      'small',
      ranked
        .filter(p => themeShare(p, theme) > 0)
        .sort((x, y) => themeShare(y, theme) - themeShare(x, theme)),
    ),
  )

  /* Same kind of publication, in the same language, as ones they follow. */
  const followedPublishers = ranked.filter(p => followed.has(p.did))
  const likeness = (p: Publisher) =>
    followedPublishers.filter(
      f =>
        publicationKind(f) === publicationKind(p) &&
        !!f.language &&
        f.language === p.language,
    ).length
  const similarRow = row(
    'similar',
    {type: 'similar'},
    'small',
    ranked
      .filter(p => !followed.has(p.did) && likeness(p) > 0)
      .sort((x, y) => likeness(y) - likeness(x)),
  )

  /* The reader's languages, beyond their own country. */
  const readerLanguageRows = readerLanguages
    .slice(0, MAX_READER_LANGUAGE_SECTIONS)
    .flatMap(code =>
      row(
        `readerLanguage-${code}`,
        {type: 'readerLanguage', language: code},
        'small',
        acrossCountries(
          rotate(
            ranked.filter(
              p => writesIn(p, code) && p.country?.toLowerCase() !== home,
            ),
            day,
          ),
          home,
        ),
      ),
    )

  const localElsewhereRow = row(
    'localElsewhere',
    {type: 'localElsewhere'},
    'small',
    acrossCountries(
      rotate(
        ranked.filter(
          p =>
            publicationKind(p) === 'local' && p.country?.toLowerCase() !== home,
        ),
        day,
      ),
      home,
    ),
  )

  const nicheRow = row(
    'niche',
    {type: 'niche'},
    'small',
    rotate(
      ranked.filter(p =>
        ['investigative', 'specialist'].includes(publicationKind(p)),
      ),
      day,
    ),
  )

  const recommended = [
    ...homeRow,
    ...placesRow,
    ...topicRows,
    ...readerLanguageRows,
    ...localElsewhereRow,
    ...nicheRow,
    ...similarRow,
  ]

  /* Popular and trending, then the range */
  shown = new Set()
  const mostFollowedRow =
    followers.size > 0
      ? row('mostFollowed', {type: 'mostFollowed'}, 'small', ranked)
      : []
  const stories = (p: Publisher) =>
    Object.values(p.themes ?? {}).reduce((sum, count) => sum + count, 0)
  const trendingRow = row(
    'trending',
    {type: 'trending'},
    'small',
    ranked.filter(p => stories(p) > 0).sort((x, y) => stories(y) - stories(x)),
  )
  /* The range rows below don't step round the big names above. */
  shown = new Set()
  const ofKind = (kind: PublicationKind) =>
    ranked.filter(p => publicationKind(p) === kind)
  const kindRow = (
    kind: Exclude<PublicationKind, 'national' | 'local'>,
  ): PublicationSection[] =>
    row(
      `kind-${kind}`,
      {type: 'kind', kind},
      'small',
      acrossCountries(rotate(ofKind(kind), day), home),
    )

  return {
    recommended,
    popular: [
      ...mostFollowedRow,
      ...trendingRow,
      ...kindRow('broadcaster'),
      ...kindRow('investigative'),
      ...kindRow('international'),
      ...kindRow('magazine'),
      ...kindRow('specialist'),
    ],
  }
}

/** Whether a publisher matches what the reader typed: its name or domain. */
export function matchesSearch(publisher: Publisher, query: string) {
  const q = query.trim().toLocaleLowerCase()
  if (!q) return true
  return (
    publisher.name.toLocaleLowerCase().includes(q) ||
    publisher.domain.toLocaleLowerCase().includes(q)
  )
}

/** A–Z by name, for the full list. */
export function byName(publishers: readonly Publisher[], locale: string) {
  return [...publishers].sort((x, y) =>
    x.name.localeCompare(y.name, locale, {sensitivity: 'base'}),
  )
}
