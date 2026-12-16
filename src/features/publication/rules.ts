import {type DutchOutletArticle} from '#/features/news/dutch/types'
import {type Publisher} from '#/features/publishers/registry'

/*
 * The rules of a publication's page (EUR-857): which of its articles and
 * stories go in which section, and the facts the app works out itself where
 * the news service has no answer yet. Pure, so they are tested on their own
 * (`__tests__/rules.test.ts`).
 */

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** How far back the page looks for Only here, Most discussed and the count. */
export const WEEK_MS = 7 * DAY

/**
 * HOOK(exclusives, EUR-864): an article this new may still be joined by
 * another publication's, as the service fits stories hourly, so Only here
 * waits this long before calling it theirs alone.
 */
export const ONLY_HERE_MIN_AGE_MS = 6 * HOUR

/** A section with fewer items than this is left out. */
export const MIN_SECTION_ITEMS = 3

/** How many items each section shows on the page. */
export const SECTION_LIMITS = {
  /** A large lead and six cards. */
  coveringNow: 7,
  onlyHere: 6,
  latest: 10,
  mostDiscussed: 5,
  videos: 4,
  people: 10,
  moreLikeThem: 5,
} as const

/** A story a publication ran an article in, as `/api/outlets/{ref}/threads` lists it. */
export type OutletThread = {
  key: string
  theme: string | null
  headline: string | null
  counts: {articles: number; outlets: number; posts?: number; events?: number}
}

/** One card of Only here: a story of theirs alone, or a single article. */
export type OnlyHereItem =
  | {
      type: 'story'
      key: string
      theme: string | null
      /** Their articles in it, newest first. */
      articles: DutchOutletArticle[]
    }
  | {type: 'article'; article: DutchOutletArticle}

/** The key that keeps an Only here card unique in its section. */
export function onlyHereKey(item: OnlyHereItem) {
  return item.type === 'story' ? `story-${item.key}` : item.article.uri
}

/**
 * HOOK(exclusives, EUR-864): what only this publication covers, worked out
 * from its own articles until the service can say. Their articles from the
 * last 7 days, at least 6 hours old, in no story another publication is in.
 * Their stories of several articles come first, in the order of `threads`
 * (biggest first), then single articles, newest first.
 *
 * `threads` are their stories of the last 7 days. The service never lists a
 * story of one article, so an article in a story it doesn't list is a single
 * one, unless the list was cut short (`threadsComplete` false), when it might
 * be in a bigger story the list didn't reach, and is left out.
 */
export function onlyHere({
  articles,
  threads,
  threadsComplete,
  now,
}: {
  /** Their articles, newest first. */
  articles: readonly DutchOutletArticle[]
  threads: readonly OutletThread[]
  threadsComplete: boolean
  now: number
}): OnlyHereItem[] {
  const byKey = new Map(threads.map(thread => [thread.key, thread]))
  const stories = new Map<string, DutchOutletArticle[]>()
  const singles: DutchOutletArticle[] = []
  for (const article of articles) {
    const age = now - Date.parse(article.publishedAt)
    if (!(age >= ONLY_HERE_MIN_AGE_MS && age <= WEEK_MS)) continue
    const key = article.thread?.key
    const thread = key ? byKey.get(key) : undefined
    if (!key || !thread) {
      if (!key || threadsComplete) singles.push(article)
      continue
    }
    if (thread.counts.outlets > 1) continue
    if (thread.counts.articles > 1) {
      stories.set(key, [...(stories.get(key) ?? []), article])
    } else {
      singles.push(article)
    }
  }
  const storyItems: OnlyHereItem[] = threads.flatMap(thread => {
    const theirs = stories.get(thread.key)
    return theirs
      ? [
          {
            type: 'story' as const,
            key: thread.key,
            theme: thread.theme,
            articles: theirs,
          },
        ]
      : []
  })
  return [
    ...storyItems,
    ...singles.map(article => ({type: 'article' as const, article})),
  ]
}

/** What each section of the page shows, once the rules are applied. */
export type PublicationPlan<Story extends {key: string}> = {
  coveringNow: Story[]
  onlyHere: OnlyHereItem[]
  latest: DutchOutletArticle[]
  mostDiscussed: Story[]
}

/**
 * Each article once, in the first section it fits, in the page's order:
 * Covering now, Only here, Latest, Most discussed. Then any section left
 * with fewer than three items is left out, except Latest, which always
 * shows. A story counts as shown once any section shows it or one of their
 * articles in it.
 */
export function planPublicationPage<Story extends {key: string}>({
  coveringNow,
  onlyHere: onlyHereItems,
  latest,
  mostDiscussed,
}: {
  coveringNow: readonly Story[]
  onlyHere: readonly OnlyHereItem[]
  /** Their articles, newest first. */
  latest: readonly DutchOutletArticle[]
  mostDiscussed: readonly Story[]
}): PublicationPlan<Story> {
  const stories = new Set<string>()
  const articles = new Set<string>()
  const enough = <T>(items: T[]) =>
    items.length >= MIN_SECTION_ITEMS ? items : []

  const covering = enough(
    uniqueBy(coveringNow, story => story.key).slice(
      0,
      SECTION_LIMITS.coveringNow,
    ),
  )
  covering.forEach(story => stories.add(story.key))

  const only = enough(
    onlyHereItems
      .filter(item =>
        item.type === 'story'
          ? !stories.has(item.key)
          : !articles.has(item.article.uri) &&
            !(item.article.thread && stories.has(item.article.thread.key)),
      )
      .slice(0, SECTION_LIMITS.onlyHere),
  )
  for (const item of only) {
    if (item.type === 'story') {
      stories.add(item.key)
      item.articles.forEach(article => articles.add(article.uri))
    } else {
      articles.add(item.article.uri)
      if (item.article.thread) stories.add(item.article.thread.key)
    }
  }

  const latestRows = uniqueBy(latest, article => article.uri)
    .filter(
      article =>
        !articles.has(article.uri) &&
        !(article.thread && stories.has(article.thread.key)),
    )
    .slice(0, SECTION_LIMITS.latest)
  for (const article of latestRows) {
    articles.add(article.uri)
    if (article.thread) stories.add(article.thread.key)
  }

  const discussed = enough(
    uniqueBy(mostDiscussed, story => story.key)
      .filter(story => !stories.has(story.key))
      .slice(0, SECTION_LIMITS.mostDiscussed),
  )

  return {
    coveringNow: covering,
    onlyHere: only,
    latest: latestRows,
    mostDiscussed: discussed,
  }
}

function uniqueBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  const seen = new Set<string>()
  return items.filter(item => {
    const k = key(item)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * HOOK(counts, EUR-865): how many articles they published in the 7 days to
 * `now`, from as many of their latest articles as the app read. `atLeast`
 * when the read stopped before reaching a week back, so there are more.
 */
export function weeklyArticles({
  articles,
  complete,
  now,
}: {
  /** Their articles, newest first. */
  articles: readonly Pick<DutchOutletArticle, 'publishedAt'>[]
  /** The read reached past a week back, or the end of their articles. */
  complete: boolean
  now: number
}): {count: number; atLeast: boolean} {
  const count = articles.filter(
    article => now - Date.parse(article.publishedAt) <= WEEK_MS,
  ).length
  return {count, atLeast: !complete}
}

/**
 * A weekly count as the facts line says it, “About 250”: exact below 20,
 * then to the nearest 5, 10 or 50.
 */
export function roundCount(count: number): number {
  if (count < 20) return count
  if (count < 100) return Math.round(count / 5) * 5
  if (count < 1000) return Math.round(count / 10) * 10
  return Math.round(count / 50) * 50
}

/**
 * The topics a publication covers now, most stories first: the service's
 * count of current stories they ran an article in, by theme.
 */
export function publicationTopics(
  themes: Readonly<Record<string, number>> | undefined,
): {slug: string; stories: number}[] {
  return Object.entries(themes ?? {})
    .filter(([, stories]) => stories > 0)
    .map(([slug, stories]) => ({slug, stories}))
    .sort((x, y) => y.stories - x.stories || x.slug.localeCompare(y.slug))
}

/**
 * Publications like this one, by facts about them and never by what other
 * readers follow: the same country first, then the same kind, then the most
 * main topics in common. Where we know what it covers, only titles that
 * share one of its main topics. Only titles in a language the reader reads; never the
 * publication itself. Titles the reader follows are left out by the caller,
 * once their follows have loaded.
 */
export function moreLikeThem({
  publication,
  publishers,
  readable,
  kindOf,
}: {
  publication: Publisher
  publishers: readonly Publisher[]
  readable: (language: string | undefined) => boolean
  /** The kind, as the page groups them (`publicationKind`). */
  kindOf: (publisher: Publisher) => string
}): Publisher[] {
  const kind = kindOf(publication)
  const topics = new Set(mainTopics(publication))
  const scored = publishers
    .filter(
      other =>
        other.did !== publication.did &&
        other.id !== publication.id &&
        readable(other.language),
    )
    .map((other, index) => ({
      other,
      index,
      country:
        !!publication.country &&
        other.country?.toLowerCase() === publication.country.toLowerCase(),
      kind: kindOf(other) === kind,
      shared: mainTopics(other).filter(slug => topics.has(slug)).length,
    }))
    /*
     * Where we know what it covers, a title must share a main topic: a sports
     * title is never like a digital-rights one, however alike their facts.
     */
    .filter(entry =>
      topics.size > 0 ? entry.shared > 0 : entry.country || entry.kind,
    )
  scored.sort(
    (x, y) =>
      Number(y.country) - Number(x.country) ||
      Number(y.kind) - Number(x.kind) ||
      y.shared - x.shared ||
      x.index - y.index,
  )
  return scored.map(entry => entry.other)
}

/**
 * What a title covers most: its three topics with the most stories. Big
 * titles cover nearly everything, so only the main ones tell titles apart.
 */
function mainTopics(publisher: Publisher) {
  return publicationTopics(publisher.themes)
    .slice(0, MAIN_TOPICS)
    .map(topic => topic.slug)
}

const MAIN_TOPICS = 3

/**
 * The reader's languages with the publication's own first, where they read
 * it, so each story card picks the publication's headline over another
 * title's in a language the reader puts first.
 */
export function theirLanguageFirst(
  language: string | undefined,
  languages: readonly string[],
): string[] {
  if (!language) return [...languages]
  const base = language.toLowerCase().split('-')[0]
  const readable = languages.some(l => l.toLowerCase().split('-')[0] === base)
  return readable
    ? [base, ...languages.filter(l => l !== base)]
    : [...languages]
}
