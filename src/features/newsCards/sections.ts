import {type PostArticle} from '#/features/articles/articles'
import {PUBLISHERS} from '#/features/publishers/publishers'
import {getPublisherRegistry} from '#/features/publishers/registry'
import {cardCanFeature, cardKind, cardTopic} from './model'
import {rankStories, storyScore} from './ranking'

export type SectionKind =
  'top' | 'popular' | 'video' | 'shorts' | 'publisher' | 'topic' | 'latest'

export type FrontSection = {
  id: string
  kind: SectionKind
  /** Publisher name for `publisher`, title-cased tag for `topic`. */
  title?: string
  publisherId?: string
  tag?: string
  articles: PostArticle[]
}

/** Sections are built from this many loaded stories; the rest flow into Latest. */
export const SECTION_WINDOW = 60
/** Below this, the page shows only Top stories and Latest. */
const THIN_FEED = 20
const TOP_PER_PUBLISHER = 2
/** A section with fewer stories than this is left out. */
const MIN_ROW = 3
/** Stories per section, so each section fills its rows on three or four columns. */
const SIZES = {
  narrow: {top: 6, twoRows: 5, oneRow: 3},
  wide: {top: 9, twoRows: 7, oneRow: 4},
} as const
const MAX_PUBLISHER_SECTIONS = 3
const MAX_TOPIC_SECTIONS = 5

function did(article: PostArticle) {
  return article.item.post.author.did
}
function postedAt(article: PostArticle) {
  return new Date(article.item.record.createdAt).getTime()
}
function newestFirst(articles: readonly PostArticle[]) {
  return [...articles].sort((x, y) => postedAt(y) - postedAt(x))
}

/** Hashtags that only repeat a publisher's name are not topics. Discover reads the bundled set. */
const PUBLISHER_TAGS = new Set(
  PUBLISHERS.flatMap(publisher => [
    publisher.id.toLowerCase(),
    publisher.id.replace(/-/g, '').toLowerCase(),
    publisher.name.replace(/\s+/g, '').toLowerCase(),
  ]),
)

/**
 * Lead is the best-ranked story with media; the rest follow by rank with at
 * most two per publisher, relaxed when too few publishers can fill the block.
 */
function topStories(ranked: readonly PostArticle[], size: number) {
  const lead = ranked.find(cardCanFeature) ?? ranked[0]
  if (!lead) return []
  const picked = [lead]
  const counts = new Map([[did(lead), 1]])
  for (const article of ranked) {
    if (picked.length >= size) break
    if (article === lead) continue
    const count = counts.get(did(article)) ?? 0
    if (count >= TOP_PER_PUBLISHER) continue
    picked.push(article)
    counts.set(did(article), count + 1)
  }
  for (const article of ranked) {
    if (picked.length >= size) break
    if (!picked.includes(article)) picked.push(article)
  }
  return picked
}

/** Discover: recommendations, each story shown once in page order. */
export function buildDiscoverSections(
  articles: readonly PostArticle[],
  now: Date,
  {
    shorts,
    top: shownTop,
    wide = false,
  }: {
    shorts: boolean
    /** Top stories already on screen; kept as they are. */
    top?: readonly PostArticle[]
    /** Four columns: every section takes enough stories to fill its rows. */
    wide?: boolean
  },
): FrontSection[] {
  const size = SIZES[wide ? 'wide' : 'narrow']
  const window = articles.slice(0, SECTION_WINDOW)
  /* By URI: the feed rebuilds story objects on every render. */
  const used = new Set<string>()
  const unused = (list: readonly PostArticle[]) =>
    list.filter(article => !used.has(article.item.uri))
  const claim = (list: PostArticle[]) => {
    for (const article of list) used.add(article.item.uri)
    return list
  }
  const ranked = rankStories(window, now)
  const sections: FrontSection[] = []

  const top = claim(shownTop ? [...shownTop] : topStories(ranked, size.top))
  if (top.length) sections.push({id: 'top', kind: 'top', articles: top})

  if (window.length >= THIN_FEED) {
    const popular = claim(unused(ranked).slice(0, size.twoRows))
    if (popular.length)
      sections.push({id: 'popular', kind: 'popular', articles: popular})

    const videos = newestFirst(unused(window)).filter(article => {
      const kind = cardKind(article)
      return kind === 'video' || kind === 'youtube'
    })
    if (videos.length >= MIN_ROW)
      sections.push({
        id: 'video',
        kind: 'video',
        articles: claim(videos.slice(0, size.twoRows)),
      })

    if (shorts) sections.push({id: 'shorts', kind: 'shorts', articles: []})

    const byPublisher = new Map<string, PostArticle[]>()
    for (const article of unused(window)) {
      const list = byPublisher.get(did(article)) ?? []
      list.push(article)
      byPublisher.set(did(article), list)
    }
    const total = (list: PostArticle[]) =>
      list.reduce((sum, article) => sum + storyScore(article, now), 0)
    const publisherGroups = [...byPublisher.entries()]
      .filter(([, list]) => list.length >= MIN_ROW)
      .sort(([, x], [, y]) => total(y) - total(x) || y.length - x.length)
      .slice(0, MAX_PUBLISHER_SECTIONS)
    for (const [publisherDid, list] of publisherGroups) {
      const publisher = getPublisherRegistry().findByDid(publisherDid)
      sections.push({
        id: `publisher-${publisherDid}`,
        kind: 'publisher',
        title: publisher?.name,
        publisherId: publisher?.id,
        articles: claim(newestFirst(list).slice(0, size.oneRow)),
      })
    }

    const tagCounts = new Map<string, number>()
    for (const article of unused(window)) {
      const topic = cardTopic(article.item.record)?.toLowerCase()
      if (!topic || PUBLISHER_TAGS.has(topic)) continue
      tagCounts.set(topic, (tagCounts.get(topic) ?? 0) + 1)
    }
    const tags = [...tagCounts.entries()]
      .filter(([, count]) => count >= MIN_ROW)
      .sort(([, x], [, y]) => y - x)
      .map(([tag]) => tag)
    let topics = 0
    for (const tag of tags) {
      if (topics >= MAX_TOPIC_SECTIONS) break
      const list = newestFirst(unused(window)).filter(
        article => cardTopic(article.item.record)?.toLowerCase() === tag,
      )
      if (list.length < MIN_ROW) continue
      sections.push({
        id: `topic-${tag}`,
        kind: 'topic',
        /* Keep the publisher's casing (#AI stays AI). */
        title: cardTopic(list[0].item.record) ?? tag,
        tag,
        articles: claim(list.slice(0, size.oneRow)),
      })
      topics++
    }
  }

  sections.push({
    id: 'latest',
    kind: 'latest',
    articles: newestFirst(unused(articles)),
  })
  return sections
}

/** Following: personal, never recommendations. Top stories then Latest. */
export function buildFollowingSections(
  articles: readonly PostArticle[],
  now: Date,
  {wide = false}: {wide?: boolean} = {},
): FrontSection[] {
  const top = topStories(
    rankStories(articles.slice(0, SECTION_WINDOW), now),
    SIZES[wide ? 'wide' : 'narrow'].top,
  )
  const shown = new Set(top)
  const sections: FrontSection[] = []
  if (top.length) sections.push({id: 'top', kind: 'top', articles: top})
  sections.push({
    id: 'latest',
    kind: 'latest',
    articles: newestFirst(articles.filter(article => !shown.has(article))),
  })
  return sections
}

export type LatestGroup = {
  bucket: 'today' | 'yesterday' | 'date'
  date: Date
  articles: PostArticle[]
}

/**
 * Group consecutive stories by local calendar day, in the order given. Latest
 * appends each loaded batch, so a day can appear again further down.
 */
export function latestGroups(
  articles: readonly PostArticle[],
  now: Date,
): LatestGroup[] {
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const groups: LatestGroup[] = []
  for (const article of articles) {
    const date = new Date(article.item.record.createdAt)
    const day = date.toDateString()
    const bucket =
      day === now.toDateString()
        ? 'today'
        : day === yesterday.toDateString()
          ? 'yesterday'
          : 'date'
    const last = groups.at(-1)
    if (last && last.date.toDateString() === day) last.articles.push(article)
    else groups.push({bucket, date, articles: [article]})
  }
  return groups
}
