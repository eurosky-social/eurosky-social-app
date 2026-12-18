import {accountByDid} from '../data/accounts'
import {STORIES} from '../data/stories'
import {topicByCode} from '../data/topics'
import {
  type FakeStory,
  type LangCode,
  type PlaceId,
  type Selection,
  type TopicCode,
} from '../types'
import {isWithin, parentMix} from './places'
import {
  effectiveNewsLanguages,
  effectivePlaces,
  effectiveTopics,
  newsLanguageFor,
} from './selection'

/**
 * A language with fewer matching stories than a page needs is “thin”: the
 * For you page shows about 40, so under 20 leaves sections empty.
 */
const THIN_BELOW = 20

/** At most this many stories come from each parent of a chosen place. */
const PARENT_MIX = 3

/**
 * How relevant a story is: +2 for a picked topic, +2 for a followed author,
 * +1 for a picked place. Topics and places are separate interests, so a story
 * needs only one of them; matching both ranks it first.
 */
function relevance(
  story: FakeStory,
  topics: readonly TopicCode[],
  places: readonly PlaceId[],
  follows: readonly string[],
) {
  return (
    (topics.includes(story.topic) ? 2 : 0) +
    (follows.includes(story.authorDid) ? 2 : 0) +
    (places.some(place => isWithin(story.placeId, place)) ? 1 : 0)
  )
}

function matching(
  languages: readonly LangCode[],
  topics: readonly TopicCode[],
  places: readonly PlaceId[],
  follows: readonly string[],
) {
  const inLanguage = STORIES.filter(s => languages.includes(s.language))
  const ranked = new Map<string, number>()
  for (const story of inLanguage) {
    const points = relevance(story, topics, places, follows)
    if (points > 0) ranked.set(story.id, points)
  }
  /* A city or region brings only the top few stories of its parents. */
  for (const place of places) {
    for (const parent of parentMix(place)) {
      inLanguage
        .filter(s => s.placeId === parent.id && !ranked.has(s.id))
        .sort((x, y) => y.score - x.score)
        .slice(0, PARENT_MIX)
        .forEach(s => ranked.set(s.id, 1))
    }
  }
  return inLanguage
    .filter(s => ranked.has(s.id))
    .sort(
      (x, y) =>
        (ranked.get(y.id) ?? 0) - (ranked.get(x.id) ?? 0) || y.score - x.score,
    )
}

/**
 * The stories for a selection, most relevant first, then by score. A chosen
 * language with too few stories is reported as thin, and stories in the fill
 * language (the app language, or English when that is thin too) are added
 * after them.
 */
export function storiesFor(
  s: Selection,
  opts: {places?: PlaceId[]} = {},
): {stories: FakeStory[]; thinLanguages: LangCode[]; fillLanguage?: LangCode} {
  const languages = effectiveNewsLanguages(s)
  const topics = effectiveTopics(s)
  const places = opts.places ?? effectivePlaces(s)
  let stories = matching(languages, topics, places, s.follows)
  const thinLanguages = languages.filter(
    language =>
      stories.filter(x => x.language === language).length < THIN_BELOW,
  )
  let fillLanguage: LangCode | undefined
  if (thinLanguages.length) {
    /* The app language fills in, unless it is thin as well; then English. */
    const app = newsLanguageFor(s.appLanguage)
    const appIsThin =
      matching([app], topics, places, s.follows).length < THIN_BELOW
    fillLanguage = appIsThin ? 'en' : app
    const seen = new Set(stories.map(x => x.id))
    const fill = matching([fillLanguage], topics, places, s.follows).filter(
      x => !seen.has(x.id),
    )
    stories = [...stories, ...fill]
  }
  return {stories, thinLanguages, fillLanguage}
}

/**
 * The best current headline for a topic, in the reader's first news language,
 * else the app language.
 */
export function sampleHeadline(topic: TopicCode, s: Selection) {
  const languages = [
    effectiveNewsLanguages(s)[0],
    newsLanguageFor(s.appLanguage),
  ]
  for (const language of languages) {
    const best = STORIES.filter(
      x => x.topic === topic && x.language === language,
    ).sort((x, y) => y.score - x.score)[0]
    if (best) return best.headline
  }
  return undefined
}

/** “Popular” where the topic is popular in the device's country, and “Trending”. */
export function topicTags(
  topic: TopicCode,
  devicePlace?: PlaceId,
): ('popular' | 'trending')[] {
  const data = topicByCode(topic)
  if (!data) return []
  const tags: ('popular' | 'trending')[] = []
  if (devicePlace && data.popularIn.includes(devicePlace)) tags.push('popular')
  if (data.trending) tags.push('trending')
  return tags
}

/**
 * What a language's news looks like: its best story, who wrote it, and how
 * many stories there are in it. Undefined when there are none.
 */
export function languageSample(code: LangCode) {
  const inLanguage = STORIES.filter(story => story.language === code)
  const story = [...inLanguage].sort((x, y) => y.score - x.score)[0]
  const account = story && accountByDid(story.authorDid)
  if (!story || !account) return undefined
  return {story, account, count: inLanguage.length}
}
