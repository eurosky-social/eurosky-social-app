import {type DutchThread} from '#/features/news/dutch/types'
import {isReadable, readableStory} from './language'

/**
 * The language filter for story lists, the list's side of the story page's
 * (`readableStory`): languages are a filter, so a story the reader can read
 * nothing of is left out, and the rest are shown by only what they can read.
 *
 * A list carries a few articles per event, not all of them. When the list
 * was read with the reader's languages (`lang`), the service's own pick in
 * them (`leadIn`) knows every article, so it leads, and it keeps a story
 * whose sample happens to hold nothing readable.
 */
export function readableListStories(
  stories: readonly DutchThread[],
  languages: readonly string[],
): DutchThread[] {
  return stories.flatMap(story => {
    const leadIn =
      story.leadIn && isReadable(story.leadIn.lang, languages)
        ? story.leadIn
        : undefined
    const readable = readableStory(story, languages)
    if (readable) return [leadIn ? {...readable, lead: leadIn} : readable]
    if (leadIn) return [{...story, lead: leadIn, events: []}]
    return []
  })
}
