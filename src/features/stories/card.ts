import {type LinkCardData, type StoryCardData} from '#/components/news/types'
import {type DutchArticle, type DutchThread} from '#/features/news/dutch/types'
import {pickReaderArticle} from './language'
import {articleHref, storyHref} from './links'

/** Outlet names a card lists before "+N". */
const OUTLET_NAMES_SHOWN = 3
/** Other outlets' headlines the hero shows under its own. */
const SIBLINGS_SHOWN = 2

/** What a story card shows, whatever its size. */
export type StoryCardModel = StoryCardData

/** Every article a list response carries for a story, lead first, once each. */
function storyArticles(story: Pick<DutchThread, 'lead' | 'events'>) {
  const seen = new Set<string>()
  const articles: DutchArticle[] = []
  const add = (article: DutchArticle | null) => {
    if (!article || seen.has(article.uri)) return
    seen.add(article.uri)
    articles.push(article)
  }
  add(story.lead)
  for (const event of story.events) {
    add(event.lead)
    event.articles.forEach(add)
  }
  return articles
}

function outletKey(article: DutchArticle): string | undefined {
  return article.outlet?.slug || article.outlet?.name || undefined
}

/**
 * A story as its card shows it: the reader's-language headline and image, the
 * coverage numbers, a few outlet names, and two other outlets' headlines.
 * `null` for a story with nothing left to show.
 */
export function toStoryCardModel(
  story: DutchThread,
  contentLanguages: readonly string[],
  /** The theme's display name; the slug, capitalised, until themes load. */
  themeName: (slug: string) => string = slug =>
    slug.charAt(0).toUpperCase() + slug.slice(1),
): StoryCardModel | null {
  const picked = pickReaderArticle(story, contentLanguages)
  const headline = picked?.article.title || story.headline
  if (!headline) return null

  const articles = storyArticles(story)
  if (picked) {
    articles.splice(articles.indexOf(picked.article), 1)
    articles.unshift(picked.article)
  }

  const names: string[] = []
  const namedOutlets = new Set<string>()
  for (const article of articles) {
    const key = outletKey(article)
    const name = article.outlet?.name
    if (!key || !name || namedOutlets.has(key)) continue
    namedOutlets.add(key)
    names.push(name)
    if (names.length === OUTLET_NAMES_SHOWN) break
  }

  const pickedOutlet = picked ? outletKey(picked.article) : undefined
  const siblingOutlets = new Set<string>(pickedOutlet ? [pickedOutlet] : [])
  const siblings: StoryCardModel['siblings'] = []
  for (const article of articles) {
    const key = outletKey(article)
    if (!key || !article.title || !article.outlet?.name) continue
    if (siblingOutlets.has(key)) continue
    siblingOutlets.add(key)
    siblings.push({
      outlet: article.outlet,
      title: article.title,
      uri: article.uri,
    })
    if (siblings.length === SIBLINGS_SHOWN) break
  }

  return {
    key: story.key,
    href: storyHref(story.key),
    headline,
    imageUrl: picked?.imageUrl ?? null,
    outlet: picked?.article.outlet ?? story.lead?.outlet ?? null,
    outlets: story.counts.outlets,
    countries: story.countries.length,
    mentions: story.counts.posts,
    theme: story.theme ? themeName(story.theme) : null,
    lastSeen: story.lastSeen,
    outletNames: names,
    moreOutlets: Math.max(0, story.counts.outlets - names.length),
    siblings,
  }
}

/** An article as a link card shows it; untitled, by its address. */
export function toLinkCardData(article: DutchArticle): LinkCardData {
  return {
    uri: article.uri,
    href: articleHref(article.uri),
    title: article.title || article.uri,
    summary: article.summary,
    imageUrl: article.imageUrl,
    outlet: article.outlet,
    lang: article.lang,
    publishedAt: article.publishedAt,
  }
}
