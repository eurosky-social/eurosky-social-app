import {
  type DutchArticle,
  type DutchArticleLookup,
  type DutchEvent,
} from '#/features/news/dutch/types'
import {linkedPostUris} from './conversation'
import {eventArticles} from './storyPage'

/** Other outlets' versions the article page lists at most. */
export const OTHER_VERSIONS_SHOWN = 4

/** What the article page shows, from the lookup and the article's event. */
export type ArticlePageModel = {
  uri: string
  title: string
  summary: string | null
  imageUrl: string | null
  publishedAt: string | null
  outletName: string | null
  /** The story it is part of; null when it is in none, or a recurring one. */
  story: {key: string; headline: string} | null
  /** The same event by other outlets, one article each. */
  otherVersions: DutchArticle[]
  /** Link-matched posts of its event. */
  postUris: string[]
  /** The outlet's own post of it, pinned first. */
  publisherPostUri: string | null
}

/**
 * The article as its page shows it. Title, outlet and post come from the
 * lookup; picture and summary from the article's own row in its event, which
 * lists every article in full. Without an event (pending, or fitted and left
 * alone), the header and the publisher's post are all there is.
 */
export function toArticlePage(
  lookup: DutchArticleLookup,
  event: DutchEvent | undefined,
): ArticlePageModel {
  const articles = event ? eventArticles(event) : []
  const own = articles.find(article => article.uri === lookup.uri)
  const outletKey = (article: {outlet?: DutchArticle['outlet']} | undefined) =>
    article?.outlet?.slug || article?.outlet?.name || undefined
  const ownOutlet = outletKey(own) ?? outletKey(lookup)
  const seenOutlets = new Set(ownOutlet ? [ownOutlet] : [])
  const otherVersions: DutchArticle[] = []
  for (const article of articles) {
    const key = outletKey(article)
    if (article.uri === lookup.uri || !article.title) continue
    if (key && seenOutlets.has(key)) continue
    if (key) seenOutlets.add(key)
    otherVersions.push(article)
    if (otherVersions.length === OTHER_VERSIONS_SHOWN) break
  }
  const thread = lookup.thread
  return {
    uri: lookup.uri,
    title: lookup.title || own?.title || lookup.uri,
    summary: own?.summary ?? null,
    imageUrl: own?.imageUrl ?? null,
    publishedAt: lookup.publishedAt ?? own?.publishedAt ?? null,
    outletName: lookup.outlet?.name ?? own?.outlet?.name ?? null,
    story:
      thread && thread.kind === 'story' && thread.headline
        ? {key: thread.key, headline: thread.headline}
        : null,
    otherVersions,
    postUris: event ? linkedPostUris([event]) : [],
    publisherPostUri: lookup.postUri ?? own?.postUri ?? null,
  }
}
