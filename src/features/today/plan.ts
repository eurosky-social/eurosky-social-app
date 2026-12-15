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
 * Stories each section takes. With every section present an edition holds
 * about 45 stories and a handful of videos: a read of 5 to 10 minutes.
 */
export const TODAY_SECTION_SIZES = {
  top: 7,
  place: 6,
  places: 6,
  topic: 4,
  followed: 3,
  discussed: 5,
  sport: 4,
  different: 1,
} as const

/** Topic sections an edition shows until the reader chooses their own. */
export const TODAY_TOPIC_COUNT = 3

/**
 * The most topic sections an edition shows, however many the reader chose.
 * Their other topics lift stories in Top stories instead.
 */
export const TODAY_TOPIC_MAX = 4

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
  /** ISO 3166-1 alpha-2. */
  country: string
  /** The other places the reader follows, as countries, with their stories. */
  places?: {countries: string[]; stories: readonly DutchThread[]}
  /** At most TODAY_TOPIC_MAX are shown; pass them in the reader's order. */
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
  const take = (stories: readonly DutchThread[], size: number) => {
    const taken: DutchThread[] = []
    for (const story of stories) {
      if (taken.length === size) break
      if (shown.has(story.key)) continue
      shown.add(story.key)
      taken.push(story)
    }
    return taken
  }

  const ranked = rankWithLocalBoost(top, country, now, boostTopics)
  const breaking = ranked[0] && isBreaking(ranked[0], now) ? ranked[0] : null
  if (breaking) shown.add(breaking.key)

  const sections: TodaySection[] = []
  const push = (id: TodaySectionId, stories: DutchThread[]) => {
    if (stories.length > 0) sections.push({id, stories})
  }

  push({kind: 'top'}, take(ranked, TODAY_SECTION_SIZES.top))
  push(
    {kind: 'place', country},
    take(
      rankWithLocalBoost(place, country, now).filter(s => isLocal(s, country)),
      TODAY_SECTION_SIZES.place,
    ),
  )
  if (places && places.countries.length > 0) {
    push(
      {kind: 'places', countries: places.countries},
      take(
        rankWithLocalBoost(places.stories, country, now).filter(s =>
          isFrom(s, places.countries),
        ),
        TODAY_SECTION_SIZES.places,
      ),
    )
  }
  for (const topic of topics.slice(0, TODAY_TOPIC_MAX)) {
    push(
      {kind: 'topic', slug: topic.slug},
      take(
        rankWithLocalBoost(topic.stories, country, now),
        TODAY_SECTION_SIZES.topic,
      ),
    )
  }
  push({kind: 'followed'}, take(followed, TODAY_SECTION_SIZES.followed))
  push({kind: 'discussed'}, take(discussed, TODAY_SECTION_SIZES.discussed))
  push(
    {kind: 'sport'},
    take(rankWithLocalBoost(sport, country, now), TODAY_SECTION_SIZES.sport),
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
