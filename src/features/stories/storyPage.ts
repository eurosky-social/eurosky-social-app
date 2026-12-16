import {
  type DutchArticle,
  type DutchEvent,
  type DutchThread,
} from '#/features/news/dutch/types'
import {localDay} from './events'
import {pickReaderArticle} from './language'

/** Days the timeline shows at most, the latest ones. */
export const TIMELINE_MAX_DAYS = 60
/** Related stories shown at most. */
export const RELATED_STORIES_SHOWN = 6

/** The story page's top-line: what happened, and who is covering it. */
export type StoryTopLine = {
  headline: string
  imageUrl: string | null
  summary: string | null
  theme: string | null
  firstSeen: string | null
  lastSeen: string | null
  outlets: number
  articles: number
  countries: number
  languages: number
}

export function toStoryTopLine(
  story: DutchThread,
  contentLanguages: readonly string[],
): StoryTopLine {
  const picked = pickReaderArticle(story, contentLanguages)
  return {
    headline: picked?.article.title || story.headline || '',
    imageUrl: picked?.imageUrl ?? null,
    summary: picked?.article.summary || story.lead?.summary || null,
    theme: story.theme,
    firstSeen: story.firstSeen,
    lastSeen: story.lastSeen,
    outlets: story.counts.outlets,
    articles: story.counts.articles,
    countries: story.countries.length,
    languages: story.languages.length,
  }
}

/** One day of the timeline. `articles` is 0 on a day with none. */
export type TimelineDay = {day: string; articles: number}

export {localDay}

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * The story's articles by the day they were published, in the reader's time
 * zone, oldest first, with quiet days in between filled in so gaps read as
 * gaps. Each article counts once, whichever event holds it. Only the latest
 * `maxDays` days.
 *
 * Publication dates, not the events' `day`: an event's day is the day of its
 * first article, so every later article of a big event would pile onto it.
 */
export function storyTimeline(
  events: readonly Pick<DutchEvent, 'lead' | 'articles'>[],
  maxDays = TIMELINE_MAX_DAYS,
): TimelineDay[] {
  const seen = new Set<string>()
  const byDay = new Map<string, number>()
  for (const event of events) {
    for (const article of eventArticles(event)) {
      if (seen.has(article.uri)) continue
      seen.add(article.uri)
      const published = new Date(article.publishedAt)
      if (Number.isNaN(published.getTime())) continue
      const day = localDay(published)
      byDay.set(day, (byDay.get(day) ?? 0) + 1)
    }
  }
  const days = [...byDay.keys()].sort()
  if (days.length === 0) return []
  const last = days[days.length - 1]
  let day = days[0]
  const earliest = addDays(last, -(maxDays - 1))
  if (day < earliest) day = earliest
  const timeline: TimelineDay[] = []
  while (day <= last) {
    timeline.push({day, articles: byDay.get(day) ?? 0})
    day = addDays(day, 1)
  }
  return timeline
}

/** An event's articles, lead first, once each. */
export function eventArticles(
  event: Pick<DutchEvent, 'lead' | 'articles'>,
): DutchArticle[] {
  const seen = new Set<string>()
  const articles: DutchArticle[] = []
  for (const article of [event.lead, ...event.articles]) {
    if (!article || seen.has(article.uri)) continue
    seen.add(article.uri)
    articles.push(article)
  }
  return articles
}

/** Other current stories on the same top topic, without this one. */
export function relatedStories(
  stories: readonly DutchThread[],
  key: string,
): DutchThread[] {
  return stories
    .filter(story => story.key !== key)
    .slice(0, RELATED_STORIES_SHOWN)
}
