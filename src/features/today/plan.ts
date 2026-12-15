import {type DutchThread} from '#/features/news/dutch/types'
import {
  type ContinentId,
  CONTINENTS,
  EU,
  EU_COUNTRIES,
  isCountry,
  isEuCountry,
} from '#/features/newsPreferences/places'
import {importanceScore} from '#/features/stories/score'

const HOUR_MS = 60 * 60 * 1000

/**
 * Stories each section takes. A normal section is 6 cards, two full rows of
 * three. A section led by a large card (local news, places) has 6 under its
 * lead. Most discussed is a top 10.
 */
export const TODAY_SECTION_SIZES = {
  top: 7,
  place: 7,
  places: 7,
  publications: 6,
  topic: 6,
  followed: 3,
  discussed: 10,
  sport: 6,
  different: 1,
} as const

/**
 * How a section's cards fill the page, so a short section never ends on a
 * part row: `rows` are rows of three, `lead` is a large card over two
 * columns of list rows.
 */
type SectionShape = 'rows' | 'lead' | 'any'

/** The most of `available` stories a section of this shape shows whole. */
export function fittingCount(available: number, shape: SectionShape) {
  if (shape === 'rows' && available > 3) return available - (available % 3)
  if (shape === 'lead' && available > 1)
    return available - (1 - (available % 2))
  return available
}

/** Topic sections an edition shows until the reader chooses their own. */
export const TODAY_TOPIC_COUNT = 3

/** How much more a story in one of the reader's topics counts in Top stories. */
export const TOPIC_BOOST = 1.3

/** How much more a story led by a publication the reader follows counts. */
export const FOLLOW_BOOST = 1.5

/** How much more a story from the reader's place counts in Top stories. */
export const LOCAL_BOOST = 1.5

/** A lead this new, and this widely covered, is breaking news. */
export const BREAKING_MAX_AGE_HOURS = 3
export const BREAKING_MIN_OUTLETS = 8

export type TodaySectionId =
  | {kind: 'top'}
  | {kind: 'place'; country: string}
  /** The other places the reader follows, together. */
  | {kind: 'places'; countries: string[]}
  /** Stories from the publications the reader follows. */
  | {kind: 'publications'}
  | {kind: 'topic'; slug: string}
  | {kind: 'followed'}
  | {kind: 'discussed'}
  | {kind: 'sport'}
  | {kind: 'different'; slug: string | null}

export type TodaySection = {
  id: TodaySectionId
  stories: DutchThread[]
}

export type TodayEditionPlan = {
  /** Pinned above everything when something big just broke. */
  breaking: DutchThread | null
  /** In page order; a section with no stories is left out. */
  sections: TodaySection[]
}

/** True for a story with an outlet from the reader's country. */
export function isLocal(
  story: Pick<DutchThread, 'countries'>,
  country: string,
) {
  const want = country.toLowerCase()
  if (want === EU) {
    return story.countries.some(c => isEuCountry(c.toLowerCase()))
  }
  return story.countries.some(c => c.toLowerCase() === want)
}

/**
 * Stories by importance, those from the reader's place, and those a
 * publication they follow covered (`boosted`), counting a little more, so
 * they rise without pushing out the day's biggest story.
 */
export function rankWithLocalBoost(
  stories: readonly DutchThread[],
  country: string,
  now: number,
  /** Theme slugs the reader chose: their stories count a little more too. */
  topics: readonly string[] = [],
): DutchThread[] {
  return stories
    .map((story, index) => ({
      story,
      index,
      score:
        importanceScore(story, now) *
        (isLocal(story, country) ? LOCAL_BOOST : 1) *
        (story.boosted ? FOLLOW_BOOST : 1) *
        (story.theme && topics.includes(story.theme) ? TOPIC_BOOST : 1),
    }))
    .sort((x, y) => y.score - x.score || x.index - y.index)
    .map(entry => entry.story)
}

/**
 * The countries behind the places a reader follows, for one news query:
 * the EU is its member states, a continent its countries. Global news adds
 * none, because Top stories already is the world's news. `exclude` is the
 * reader's home, which has its own section.
 */
export function countriesOfPlaces(
  places: readonly string[],
  exclude?: string,
): string[] {
  const out = new Set<string>()
  for (const place of places) {
    const countries =
      place === EU
        ? EU_COUNTRIES
        : place.startsWith('c:')
          ? (CONTINENTS[place.slice(2) as ContinentId] ?? [])
          : isCountry(place)
            ? [place]
            : []
    for (const country of countries) out.add(country)
  }
  if (exclude) out.delete(exclude)
  return [...out].sort()
}

/** True for a story an outlet in any of `countries` covered. */
export function isFrom(
  story: Pick<DutchThread, 'countries'>,
  countries: readonly string[],
) {
  return story.countries.some(c => countries.includes(c.toLowerCase()))
}

/** The lead counts as breaking when it is new and already widely covered. */
export function isBreaking(story: DutchThread, now: number) {
  if (!story.firstSeen) return false
  const first = Date.parse(story.firstSeen)
  if (Number.isNaN(first)) return false
  return (
    now - first <= BREAKING_MAX_AGE_HOURS * HOUR_MS &&
    story.counts.outlets >= BREAKING_MIN_OUTLETS
  )
}

/**
 * One edition of Today, top to bottom: an optional breaking story, then
 * global news (Top stories), local news (where the reader lives, then the
 * other places they follow, together), their topics, Most discussed, Sport
 * when they chose it, and one story from somewhere different. A story
 * appears once, in the first section that wants it. The page puts Watch, the
 * weather and the end around these.
 */
export function planTodayEdition({
  top,
  place,
  country,
  places,
  publications = [],
  topics,
  boostTopics = [],
  followed = [],
  discussed,
  sport = [],
  different,
  now = Date.now(),
}: {
  top: readonly DutchThread[]
  place: readonly DutchThread[]
  /**
   * ISO 3166-1 alpha-2: where the reader lives, or where they are. Undefined
   * when neither is known: there is no local section then.
   */
  country?: string
  /** The other places the reader follows, as countries, with their stories. */
  places?: {countries: string[]; stories: readonly DutchThread[]}
  /** Stories the publications the reader follows covered. */
  publications?: readonly DutchThread[]
  /** One section each; pass them in the reader’s order. */
  topics: readonly {slug: string; stories: readonly DutchThread[]}[]
  /** All the reader's topics, to lift their stories in Top stories. */
  boostTopics?: readonly string[]
  followed?: readonly DutchThread[]
  discussed: readonly DutchThread[]
  /** Empty when the reader did not choose sport. */
  sport?: readonly DutchThread[]
  /** Themes outside the reader's topics, the most unusual first. */
  different: readonly {slug: string; stories: readonly DutchThread[]}[]
  now?: number
}): TodayEditionPlan {
  const shown = new Set<string>()
  const take = (
    stories: readonly DutchThread[],
    size: number,
    shape: SectionShape = 'any',
  ) => {
    const fresh: DutchThread[] = []
    for (const story of stories) {
      if (fresh.length === size) break
      if (!shown.has(story.key)) fresh.push(story)
    }
    const taken = fresh.slice(0, fittingCount(fresh.length, shape))
    for (const story of taken) shown.add(story.key)
    return taken
  }

  /* No home: nothing counts as local. */
  const home = country ?? ''
  const ranked = rankWithLocalBoost(top, home, now, boostTopics)
  const breaking = ranked[0] && isBreaking(ranked[0], now) ? ranked[0] : null
  if (breaking) shown.add(breaking.key)

  const sections: TodaySection[] = []
  const push = (id: TodaySectionId, stories: DutchThread[]) => {
    if (stories.length > 0) sections.push({id, stories})
  }

  push({kind: 'top'}, take(ranked, TODAY_SECTION_SIZES.top))
  if (country) {
    push(
      {kind: 'place', country},
      take(
        rankWithLocalBoost(place, country, now).filter(s =>
          isLocal(s, country),
        ),
        TODAY_SECTION_SIZES.place,
        'lead',
      ),
    )
  }
  if (places && places.countries.length > 0) {
    push(
      {kind: 'places', countries: places.countries},
      take(
        rankWithLocalBoost(places.stories, home, now).filter(s =>
          isFrom(s, places.countries),
        ),
        TODAY_SECTION_SIZES.places,
        'lead',
      ),
    )
  }
  push(
    {kind: 'publications'},
    take(
      rankWithLocalBoost(publications, home, now),
      TODAY_SECTION_SIZES.publications,
      'rows',
    ),
  )
  for (const topic of topics) {
    push(
      {kind: 'topic', slug: topic.slug},
      take(
        rankWithLocalBoost(topic.stories, home, now),
        TODAY_SECTION_SIZES.topic,
        'rows',
      ),
    )
  }
  push({kind: 'followed'}, take(followed, TODAY_SECTION_SIZES.followed))
  /*
   * Most discussed is a ranking, so it is always the true top 10, even when
   * some of them are also shown higher up.
   */
  const topTen = discussed.slice(0, TODAY_SECTION_SIZES.discussed)
  for (const story of topTen) shown.add(story.key)
  push({kind: 'discussed'}, topTen)
  push(
    {kind: 'sport'},
    take(
      rankWithLocalBoost(sport, home, now),
      TODAY_SECTION_SIZES.sport,
      'rows',
    ),
  )
  for (const theme of different) {
    const picked = take(theme.stories, TODAY_SECTION_SIZES.different)
    if (picked.length > 0) {
      push({kind: 'different', slug: theme.slug}, picked)
      break
    }
  }
  return {breaking, sections}
}
