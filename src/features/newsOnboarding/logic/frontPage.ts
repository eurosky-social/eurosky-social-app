import {STORIES} from '../data/stories'
import {
  type FakeStory,
  type PlaceId,
  type Selection,
  type TopicCode,
} from '../types'
import {isWithin} from './places'
import {effectiveNewsLanguages, newsLanguageFor} from './selection'

/** How many stories each picked topic adds to the front page. */
export const STORIES_PER_TOPIC = 3

export type FrontPageBlock = {topic: TopicCode; stories: FakeStory[]}

/**
 * Keep the ranking, but take each author's best story before anyone's
 * second, so a block shows several voices.
 */
function mixVoices(stories: FakeStory[]) {
  const seen = new Set<string>()
  const first: FakeStory[] = []
  const rest: FakeStory[] = []
  for (const story of stories) {
    if (seen.has(story.authorDid)) {
      rest.push(story)
    } else {
      seen.add(story.authorDid)
      first.push(story)
    }
  }
  return [...first, ...rest]
}

/**
 * The topic step's front page: one block of stories per picked topic, in tap
 * order, and nothing until a topic is picked. A block depends only on the
 * topics picked before it, so adding a topic never changes what is already
 * there. Stories from the reader's places come first; a thin news language
 * is topped up from the app language, then English.
 */
export function frontPageBlocks(
  s: Selection,
  places: readonly PlaceId[],
): FrontPageBlock[] {
  const languages = effectiveNewsLanguages(s)
  const fallback = [newsLanguageFor(s.appLanguage), 'en']
  const used = new Set<string>()
  const local = (story: FakeStory) =>
    places.some(place => isWithin(story.placeId, place)) ? 1 : 0
  const ranked = (stories: FakeStory[]) =>
    stories.sort((x, y) => local(y) - local(x) || y.score - x.score)

  return s.topics.map(topic => {
    const pool = STORIES.filter(x => x.topic === topic && !used.has(x.id))
    const own = ranked(pool.filter(x => languages.includes(x.language)))
    const fill = ranked(
      pool.filter(
        x => !languages.includes(x.language) && fallback.includes(x.language),
      ),
    )
    const stories = mixVoices([...own, ...fill]).slice(0, STORIES_PER_TOPIC)
    for (const story of stories) used.add(story.id)
    return {topic, stories}
  })
}
