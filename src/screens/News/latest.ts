import {type LinkCardData} from '#/components/news/types'
import {type PostArticle} from '#/features/articles/articles'
import {cardKind} from '#/features/newsCards/model'
import {isCountry} from '#/features/newsPreferences/places'
import {type Publisher} from '#/features/publishers/registry'
import {isReadable} from '#/features/stories/language'
import {toWatchVideo, type WatchVideo} from '#/features/watch/videos'

/** What one section of Local or Following shows: articles, then videos. */
export type LatestItems = {
  /** Newest first, each article once. */
  links: LinkCardData[]
  /** Newest first. */
  videos: WatchVideo[]
}

/**
 * The places Local has a section for, in the reader's order: their home
 * first, then the countries they added. Global news, the EU and continents
 * are not local, so they have none.
 */
export function localPlaces({
  home,
  places,
}: {
  home?: string
  places: readonly string[]
}): string[] {
  const out: string[] = []
  for (const place of [home, ...places]) {
    const code = place?.trim().toLowerCase()
    if (code && isCountry(code) && !out.includes(code)) out.push(code)
  }
  return out
}

/**
 * The publications of one country the reader can read. A publication whose
 * language is known and not one of theirs is left out before anything is
 * asked of it; one whose language is unknown stays, and its posts are
 * checked one by one.
 */
export function placePublishers(
  publishers: readonly Publisher[],
  country: string,
  languages: readonly string[],
  excluded: ReadonlySet<string> = new Set(),
): Publisher[] {
  return publishers.filter(
    publisher =>
      publisher.country?.toLowerCase() === country &&
      !excluded.has(publisher.did) &&
      (!publisher.language || isReadable(publisher.language, languages)),
  )
}

/**
 * A publication's post as a card that opens the article itself, on the
 * publication's own site. Null for a post that links to no article.
 */
export function toLatestLink(
  article: PostArticle,
  publisher?: Pick<Publisher, 'id' | 'name' | 'did' | 'country' | 'language'>,
): LinkCardData | null {
  const external = article.external
  const title = external?.title.trim()
  if (!external || !title) return null
  const author = article.item.post.author
  const langs = (article.item.record as {langs?: unknown}).langs
  const postLanguage = Array.isArray(langs)
    ? langs.find((lang): lang is string => typeof lang === 'string')
    : undefined
  return {
    uri: article.item.uri,
    href: external.uri,
    title,
    summary: external.description.trim() || null,
    imageUrl: external.thumb ?? null,
    outlet: publisher
      ? {
          slug: publisher.id,
          name: publisher.name,
          did: publisher.did,
          country: publisher.country ?? null,
        }
      : {name: author.displayName?.trim() || author.handle, did: author.did},
    lang:
      postLanguage?.toLowerCase().split(/[-_]/)[0] ??
      publisher?.language ??
      null,
    publishedAt: article.item.record.createdAt,
  }
}

/**
 * The articles and videos among a section's posts, each newest first. A
 * video opens in Videos; an article opens on the publication's site. Posts
 * that are neither (text alone, pictures, quotes) are left out, and an
 * article posted twice shows once. GIFs are neither.
 */
export function latestItems(
  articles: readonly PostArticle[],
  findPublisher: (did: string) => Publisher | undefined,
): LatestItems {
  const links: LinkCardData[] = []
  const videos: WatchVideo[] = []
  const seenLinks = new Set<string>()
  const seenVideos = new Set<string>()
  for (const article of articles) {
    const kind = cardKind(article)
    /* A GIF is a picture that moves, not a video to watch. */
    if (
      article.media?.type === 'video' &&
      article.media.view.presentation === 'gif'
    )
      continue
    if (kind === 'video' || kind === 'youtube') {
      const video = toWatchVideo(article.item.post)
      if (video && !seenVideos.has(video.uri)) {
        seenVideos.add(video.uri)
        videos.push(video)
      }
      continue
    }
    if (kind !== 'article' && kind !== 'link') continue
    const link = toLatestLink(
      article,
      findPublisher(article.item.post.author.did),
    )
    if (!link) continue
    const key = articleKey(link.href)
    if (seenLinks.has(key)) continue
    seenLinks.add(key)
    links.push(link)
  }
  const time = (value?: string | null) => (value ? Date.parse(value) || 0 : 0)
  links.sort((x, y) => time(y.publishedAt) - time(x.publishedAt))
  videos.sort((x, y) => time(y.at) - time(x.at))
  return {links, videos}
}

/**
 * The same article posted twice often carries different tracking
 * parameters, so articles are told apart by address without its query and
 * fragment.
 */
function articleKey(href: string) {
  try {
    const url = new URL(href)
    return `${url.host.replace(/^www\./, '')}${url.pathname.replace(/\/$/, '')}`
  } catch {
    return href
  }
}
