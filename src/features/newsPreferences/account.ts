import {nanoid} from 'nanoid/non-secure'

import {type AppNux} from '#/state/queries/nuxs/definitions'
import {ALL_TOPICS} from '#/features/newsFeed/sources'
import {
  makeDefaultNewsFeedPrefs,
  type NewsFeedPrefs,
  type NewsInterest,
} from '#/features/newsFeed/state/prefs'
import {onboardedFromNuxs, welcomedFromNuxs} from './flags'
import {type ContinentId, CONTINENTS, EU, EU_COUNTRIES, GLOBAL} from './places'
import {DEFAULT_NEWS_PREFERENCES, type NewsPreferences} from './types'

/**
 * Moving the reader's news preferences between this app's shape and the
 * account, in the schema the news tab uses (EUR-847). They live in the
 * private `app.bsky.news.prefs` preference:
 *
 * - The places are `interests`, one per place, so the news tab shows the
 *   same places. A country the reader gave as where they live, before that
 *   question went (2026-12-18), is the interest with the id `home`: it reads
 *   as the first place here, and Mu Social's news tab still reads it as home
 *   until the reader takes that country out. No new home is ever written.
 * - Topics and languages are the top-level `topics` and `languages`, which
 *   the news feed reads too.
 * - Whether setup ran and the welcome was seen are NUX flags (`flags.ts`),
 *   and the name is the profile's display name, so neither is in the prefs.
 */

/** The id of the interest that holds where the reader lives. */
export const HOME_INTEREST = 'home'

/**
 * Places that are not one country are interests with a fixed id, a standard
 * code (EUR-804): `eu` for the EU, and UN M49 for the world and the
 * continents. They hold their countries, so the news tab shows the same
 * news; Global holds none, which the news tab reads as everywhere.
 */
const REGION_INTERESTS: Record<string, string> = {
  [GLOBAL]: '001',
  [EU]: 'eu',
  'c:europe': '150',
  'c:africa': '002',
  'c:asia': '142',
  /* North America with Central America and the Caribbean, as in places.ts. */
  'c:namerica': '003',
  'c:samerica': '005',
  'c:oceania': '009',
}

const REGION_OF_INTEREST = new Map(
  Object.entries(REGION_INTERESTS).map(([place, id]) => [id, place]),
)

/**
 * The place an interest with a fixed id stands for (`eu`, `g` or
 * `c:<continent>`), so the news tab can name it rather than list its
 * countries.
 */
export function regionOfInterest(id: string): string | undefined {
  return REGION_OF_INTEREST.get(id)
}

/** The countries a region's interest holds. */
function regionCountries(place: string): string[] {
  if (place === GLOBAL) return []
  if (place === EU) return [...EU_COUNTRIES]
  return [...CONTINENTS[place.slice(2) as ContinentId]]
}

/** A new interest for one of the reader's places, as the news tab makes one. */
function makeInterest(id: string, countries: string[]): NewsInterest {
  return {
    id,
    name: '',
    countries,
    subLocations: [],
    themes: [],
    excludedOutlets: [],
    strictOutlets: false,
  }
}

/**
 * Home and the other places, read from the interests. Home is the first
 * country of the `home` interest. An interest the news tab made, or countries
 * it added to Home, count each as a place, so the two stay in step; an
 * interest from everywhere (no countries) is not a place.
 */
function placesOf(interests: NewsInterest[]) {
  const home = interests.find(i => i.id === HOME_INTEREST)?.countries[0]
  const places: string[] = []
  const add = (place: string) => {
    if (place !== home && !places.includes(place)) places.push(place)
  }
  for (const interest of interests) {
    const region = REGION_OF_INTEREST.get(interest.id)
    if (region) add(region)
    else interest.countries.forEach(add)
  }
  return {home, places}
}

/**
 * The interests with the reader's places written in. Interests keep their
 * order and everything the news tab set on them; only countries the reader
 * took out are removed, with the places inside them, and an interest left
 * with no countries goes. New places are added at the end. The home interest
 * stays while its country is still a place, and goes when it is taken out.
 */
function withPlaces(
  interests: NewsInterest[],
  {places}: Pick<NewsPreferences, 'places'>,
): NewsInterest[] {
  const saved = interests.find(i => i.id === HOME_INTEREST)?.countries[0]
  const home = saved && places.includes(saved) ? saved : undefined
  const wanted = places.filter(place => place !== home)
  const out: NewsInterest[] = []
  for (const interest of interests) {
    if (interest.id === HOME_INTEREST) {
      if (!home) continue
      /* A new home starts afresh: its places and outlets were the old one's. */
      if (interest.countries[0] !== home) {
        out.push(makeInterest(HOME_INTEREST, [home]))
        continue
      }
    }
    const region = REGION_OF_INTEREST.get(interest.id)
    if (region) {
      if (wanted.includes(region)) out.push(interest)
      continue
    }
    if (interest.countries.length === 0) {
      out.push(interest)
      continue
    }
    const countries = interest.countries.filter(
      country => country === home || wanted.includes(country),
    )
    if (countries.length === interest.countries.length) {
      out.push(interest)
    } else if (countries.length > 0) {
      out.push({
        ...interest,
        countries,
        /* Sub-locations are labels such as `nl-utrecht`. */
        subLocations: interest.subLocations.filter(label =>
          countries.includes(label.split('-')[0]),
        ),
      })
    }
  }

  if (home && !out.some(i => i.id === HOME_INTEREST)) {
    out.unshift(makeInterest(HOME_INTEREST, [home]))
  }
  const ids = new Set(out.map(i => i.id))
  const covered = new Set(
    out
      .filter(i => !REGION_OF_INTEREST.has(i.id))
      .flatMap(i =>
        i.id === HOME_INTEREST ? i.countries.slice(1) : i.countries,
      ),
  )
  for (const place of wanted) {
    const region = REGION_INTERESTS[place]
    if (region) {
      if (!ids.has(region)) {
        out.push(makeInterest(region, regionCountries(place)))
      }
    } else if (!covered.has(place)) {
      out.push(makeInterest(nanoid(), [place]))
    }
  }
  return out
}

/**
 * Whether the prefs still hold the fields this app wrote before EUR-847
 * (`home`, `places`, `name`, `onboarded`, `welcomed`), which are moved off
 * them once.
 */
export function hasOldFields(prefs: NewsFeedPrefs | null | undefined) {
  return (
    !!prefs &&
    (prefs.home !== undefined ||
      prefs.places !== undefined ||
      prefs.name !== undefined ||
      prefs.onboarded !== undefined ||
      prefs.welcomed !== undefined)
  )
}

/**
 * Whether the account's prefs hold any of the reader's places, from this app
 * or the news tab, or this app's old fields.
 */
export function hasNewsChoices(prefs: NewsFeedPrefs | null | undefined) {
  if (!prefs) return false
  const {home, places} = placesOf(prefs.interests)
  return home !== undefined || places.length > 0 || hasOldFields(prefs)
}

/**
 * The reader's preferences, read from the account's prefs and flags. Until
 * an account's old fields are moved, they stand in: their places join the
 * interests', and setup and the welcome are read from them when the flags
 * are not set.
 */
export function fromAccount(
  prefs: NewsFeedPrefs,
  nuxs: readonly AppNux[],
): NewsPreferences {
  const flagged = onboardedFromNuxs(nuxs)
  const saved = placesOf(prefs.interests)
  /* Where the reader said they live is their first place. */
  const home = saved.home ?? prefs.home
  const places = [
    ...(home ? [home] : []),
    ...saved.places,
    ...(prefs.places ?? []),
  ].filter((place, i, all) => all.indexOf(place) === i)
  return {
    ...DEFAULT_NEWS_PREFERENCES,
    places,
    languages: prefs.languages,
    // "All topics" is the news feed's own setting, not a topic.
    topics: prefs.topics.filter(topic => topic !== ALL_TOPICS),
    onboarded: flagged ?? prefs.onboarded,
    welcomed: flagged ? welcomedFromNuxs(nuxs) : prefs.welcomed,
  }
}

/**
 * The account's prefs with the reader's preferences written in, keeping
 * everything else the news feed and the news tab store there, and leaving out
 * the old fields.
 */
export function toAccount(
  preferences: NewsPreferences,
  base: NewsFeedPrefs | null | undefined,
): NewsFeedPrefs {
  const {
    home: _home,
    places: _places,
    name: _name,
    onboarded: _onboarded,
    welcomed: _welcomed,
    ...kept
  } = base ?? makeDefaultNewsFeedPrefs()
  return {
    ...kept,
    interests: withPlaces(kept.interests, preferences),
    languages: preferences.languages,
    /*
     * No topics chosen is all topics to the news tab, whose feed takes empty
     * topics to mean it was never set up.
     */
    topics: preferences.topics.length ? preferences.topics : [ALL_TOPICS],
  }
}
