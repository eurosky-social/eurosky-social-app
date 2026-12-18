import {AppLanguage} from '#/locale/languages'
import {QUICK_LANGUAGES} from '../data/languages'
import {TOPICS} from '../data/topics'
import {
  type LangCode,
  type PlaceId,
  type Selection,
  type TopicCode,
} from '../types'

/** Which of the dataset's two label languages to show for an app language. */
export function labelLanguage(appLanguage: AppLanguage): 'en' | 'de' {
  return appLanguage === AppLanguage.de ? 'de' : 'en'
}

/** Fewer picks than this asks “Are you sure?”. */
export const CONFIRM_BELOW = 3

/** The count the nudge copy encourages. */
export const NUDGE_TARGET = 5

/** Whether continuing with this many picks should ask first. */
export function needsConfirmation(count: number) {
  return count < CONFIRM_BELOW
}

/**
 * The news language that matches an app language: the full tag where it is a
 * quick pick (`pt-PT`), otherwise the base code (`en-GB` → `en`).
 */
export function newsLanguageFor(appLanguage: AppLanguage | string): LangCode {
  if (QUICK_LANGUAGES.some(language => language.code === appLanguage)) {
    return appLanguage
  }
  return appLanguage.split('-')[0]
}

/** The reader's news languages, or the app language when none are picked. */
export function effectiveNewsLanguages(s: Selection): LangCode[] {
  return s.newsLanguages.length
    ? s.newsLanguages
    : [newsLanguageFor(s.appLanguage)]
}

/**
 * The reader's topics, topped up with the most popular ones to three when
 * they confirmed fewer.
 */
export function effectiveTopics(s: Selection): TopicCode[] {
  if (s.topics.length >= CONFIRM_BELOW) return s.topics
  const fill = TOPICS.map(t => t.code).filter(code => !s.topics.includes(code))
  return [...s.topics, ...fill].slice(0, CONFIRM_BELOW)
}

/** The reader's places, or Global and Europe when none are picked. */
export function effectivePlaces(s: Selection): PlaceId[] {
  return s.places.length ? s.places : ['global', 'm49:150']
}

/** The old news feed's topic slugs, as IPTC topics. `general` has none. */
const LEGACY_TOPICS: Record<string, TopicCode> = {
  politics: 'medtop:11000000',
  economy: 'medtop:04000000',
  business: 'medtop:04000000',
  'art-culture': 'medtop:01000000',
  culture: 'medtop:01000000',
  arts: 'medtop:01000000',
  sport: 'medtop:15000000',
  sports: 'medtop:15000000',
  tech: 'medtop:13000000',
  technology: 'medtop:13000000',
  science: 'medtop:13000000',
  health: 'medtop:07000000',
  climate: 'medtop:06000000',
  environment: 'medtop:06000000',
}

/** The old news feed's region ids (`newsFeed/sources.ts`), as places. */
const LEGACY_REGIONS: Record<string, PlaceId> = {
  global: 'global',
  europe: 'm49:150',
  belgium: 'iso:BE',
  dk: 'iso:DK',
  france: 'iso:FR',
  germany: 'iso:DE',
  spain: 'iso:ES',
  uk: 'iso:GB',
  netherlands: 'iso:NL',
  'nl-drenthe': 'iso:NL-DR',
  'nl-flevoland': 'iso:NL-FL',
  'nl-friesland': 'iso:NL-FR',
  'nl-gelderland': 'iso:NL-GE',
  'nl-groningen': 'iso:NL-GR',
  'nl-limburg': 'iso:NL-LI',
  'nl-noord-brabant': 'iso:NL-NB',
  'nl-noord-holland': 'iso:NL-NH',
  'nl-overijssel': 'iso:NL-OV',
  'nl-utrecht': 'iso:NL-UT',
  'nl-zeeland': 'iso:NL-ZE',
  'nl-zuid-holland': 'iso:NL-ZH',
}

function unique<T>(items: (T | undefined)[]) {
  return items.filter(
    (item, index): item is T =>
      item !== undefined && items.indexOf(item) === index,
  )
}

/**
 * A Mu Social account's old news picks, as a starting point: topics mapped to
 * IPTC (unknown and `general` dropped) and regions mapped to places.
 */
export function mapLegacyPicks(old: {topics: string[]; regions: string[]}): {
  topics: TopicCode[]
  places: PlaceId[]
} {
  return {
    topics: unique(old.topics.map(slug => LEGACY_TOPICS[slug])),
    places: unique(old.regions.map(id => LEGACY_REGIONS[id])),
  }
}
