import {type DutchArticle, type DutchThread} from '#/features/news/dutch/types'

/**
 * Stories without the articles of `excluded` publications (by DID): an event
 * left with none of its articles goes, and a story whose lead was theirs is
 * led by its next article. A story with nothing left goes. Used on the
 * reader's own pages, after the language filter (`readableListStories`), for
 * publications the reader unticked in Mu Social (`useExcludedPublications`).
 */
export function withoutPublications<
  T extends Pick<DutchThread, 'lead' | 'events'>,
>(stories: readonly T[], excluded: ReadonlySet<string>): T[] {
  if (excluded.size === 0) return [...stories]
  const kept = (article: DutchArticle | null | undefined) =>
    !!article && !(article.outlet?.did && excluded.has(article.outlet.did))
  return stories.flatMap(story => {
    const events = story.events.flatMap(event => {
      const [lead, ...articles] = [event.lead, ...event.articles].filter(
        (article): article is DutchArticle => kept(article),
      )
      if (!lead) return []
      return [
        {
          ...event,
          lead,
          articles,
          headline: kept(event.lead) ? event.headline : null,
        },
      ]
    })
    const lead = kept(story.lead)
      ? story.lead
      : (events.find(event => event.lead?.title)?.lead ?? events[0]?.lead)
    return lead ? [{...story, lead, events}] : []
  })
}
