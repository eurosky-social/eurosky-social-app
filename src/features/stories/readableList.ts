import {type DutchArticle, type DutchThread} from '#/features/news/dutch/types'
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
 *
 * A picture isn't text, so when nothing readable has one, the card keeps the
 * story's first picture from any article, as it did before the filter.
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
    if (readable) {
      return [
        withPicture(leadIn ? {...readable, lead: leadIn} : readable, story),
      ]
    }
    if (leadIn)
      return [withPicture({...story, lead: leadIn, events: []}, story)]
    return []
  })
}

/** Every article on the story: its leads first, then each event's articles. */
function articlesOf(story: DutchThread): DutchArticle[] {
  return [
    story.leadIn,
    story.lead,
    ...story.events.flatMap(event => [event.lead, ...event.articles]),
  ].filter((article): article is DutchArticle => !!article)
}

/**
 * The shown story, its lead carrying the first picture on the whole story
 * when nothing shown has one.
 */
function withPicture(shown: DutchThread, story: DutchThread): DutchThread {
  if (!shown.lead || articlesOf(shown).some(article => !!article.imageUrl)) {
    return shown
  }
  const imageUrl = articlesOf(story).find(
    article => !!article.imageUrl,
  )?.imageUrl
  return imageUrl ? {...shown, lead: {...shown.lead, imageUrl}} : shown
}
