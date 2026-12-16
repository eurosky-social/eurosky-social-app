import {type FeedPostSlice} from '#/state/queries/post-feed'
import {articleFromPost, type PostArticle} from '#/features/articles/articles'
import {isReadable} from '#/features/stories/language'
import {getPublisherRegistry, type PublisherRegistry} from './registry'

/** Preserve the API's round-robin order and the original post identities. */
export function articlesFromPublisherFeed(
  slices: readonly FeedPostSlice[],
  registry = getPublisherRegistry(),
) {
  const seen = new Set<string>()
  const articles: PostArticle[] = []
  for (const slice of slices) {
    if (slice.reason) continue
    const item = slice.items.find(item => item.uri === slice.feedPostUri)
    if (
      !item ||
      item.record.reply ||
      !registry.findByDid(item.post.author.did) ||
      seen.has(item.uri)
    )
      continue
    seen.add(item.uri)
    articles.push(articleFromPost(item))
  }
  return articles
}

/**
 * Whether the reader can read a publication's post: one of the post's own
 * languages, else its publication's language, is one of theirs. A post with
 * neither stays rather than vanish on a guess. No reader languages means no
 * filter.
 */
export function isReadableArticle(
  article: Pick<PostArticle, 'item'>,
  languages: readonly string[],
  registry: Pick<PublisherRegistry, 'findByDid'> = getPublisherRegistry(),
): boolean {
  if (languages.length === 0) return true
  const post = article.item.post
  const langs = (post.record as {langs?: unknown})?.langs
  const tagged = Array.isArray(langs)
    ? langs.filter((lang): lang is string => typeof lang === 'string')
    : []
  if (tagged.length > 0) {
    return tagged.some(lang => isReadable(lang, languages))
  }
  const language = registry.findByDid(post.author.did)?.language
  return !language || isReadable(language, languages)
}
