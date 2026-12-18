import {type DutchArticle, type DutchThread} from '#/features/news/dutch/types'
import {localDay} from './events'

/** The article a story is shown by, and the image to show with it. */
export type ReaderArticle = {
  article: DutchArticle
  imageUrl: string | null
}

/** `en-GB` and `en` are the same language for picking an article. */
function primaryLanguage(code: string | null | undefined): string | undefined {
  return code ? code.split(/[-_]/)[0].toLowerCase() : undefined
}

/**
 * The story's articles in the order the pick looks at them: the story's lead,
 * then each event's lead and articles, in the order the service sent them.
 */
function candidates(story: Pick<DutchThread, 'lead' | 'events'>) {
  const articles: DutchArticle[] = []
  if (story.lead) articles.push(story.lead)
  for (const event of story.events) {
    if (event.lead) articles.push(event.lead)
    articles.push(...event.articles)
  }
  return articles
}

/*
 * HOOK(onboarding, EUR-781): the Stories list, story and article pages pass
 * the news languages (`useNewsLanguages`).
 */
/**
 * The article a reader sees a story by: the first titled article in the first
 * of their content languages that has one, else the story's lead. Its image,
 * else the lead's, else the first image any other outlet has on the story.
 *
 * The service can pick this itself (`lang`, `leadIn`) but drops the stories
 * with no article in those languages, so the app picks instead.
 */
export function pickReaderArticle(
  story: Pick<DutchThread, 'lead' | 'events'>,
  contentLanguages: readonly string[],
): ReaderArticle | null {
  const lead = story.lead
  const articles = candidates(story)
  let picked: DutchArticle | undefined
  for (const language of contentLanguages) {
    const wanted = primaryLanguage(language)
    picked = articles.find(
      article => !!article.title && primaryLanguage(article.lang) === wanted,
    )
    if (picked) break
  }
  const article = picked ?? lead ?? articles.find(a => !!a.title)
  if (!article) return null
  return {
    article,
    imageUrl:
      article.imageUrl ||
      lead?.imageUrl ||
      articles.find(other => !!other.imageUrl)?.imageUrl ||
      null,
  }
}

/** The reader's languages as base codes, each once: `en-GB` and `en` are one. */
export function readerLanguages(languages: readonly string[]): string[] {
  const out: string[] = []
  for (const language of languages) {
    const code = primaryLanguage(language.trim())
    if (code && !out.includes(code)) out.push(code)
  }
  return out
}

/**
 * Whether the reader can read something in `lang`. Unknown languages are not
 * readable: there is no point showing text the reader may not understand. No
 * reader languages at all means no filter.
 */
export function isReadable(
  lang: string | null | undefined,
  languages: readonly string[],
): boolean {
  if (languages.length === 0) return true
  const code = primaryLanguage(lang)
  return !!code && languages.some(l => primaryLanguage(l) === code)
}

/** Publication times of the articles, in milliseconds, skipping bad dates. */
function publishedTimes(articles: readonly DutchArticle[]): number[] {
  return articles
    .map(article => new Date(article.publishedAt).getTime())
    .filter(time => !Number.isNaN(time))
}

/*
 * The language filter for the story page: languages are a filter, not an
 * order, so anything the reader cannot read is left out rather than ranked
 * lower or folded away.
 */
/**
 * The story with only the articles the reader can read. Each event keeps its
 * lead when readable, else its first readable article; events with none are
 * dropped. An event's own headline is kept only when its lead is readable,
 * since the headline is that article's title, and its counts go so they are
 * counted from what is shown. Null when nothing in it is readable.
 *
 * Dates follow what is shown too. The service dates an event by its first
 * article in any language, and a story by the first and last articles it
 * saw, so an event of German articles from 10 Dec could read "8 Dec" because
 * of a Dutch article the reader never sees. Each event's day becomes the
 * reader's local day of its first readable article, and the story's
 * `firstSeen` and `lastSeen` its first and last readable articles, matching
 * the timeline, which counts the same articles.
 */
export function readableStory<T extends Pick<DutchThread, 'lead' | 'events'>>(
  story: T,
  languages: readonly string[],
): T | null {
  if (languages.length === 0) return story
  const readable = (article: DutchArticle | null | undefined) =>
    !!article && isReadable(article.lang, languages)
  const events = story.events.flatMap(event => {
    const articles = [event.lead, ...event.articles].filter(
      (article): article is DutchArticle => readable(article),
    )
    if (articles.length === 0) return []
    const leadReadable = readable(event.lead)
    const [lead, ...rest] = articles
    const times = publishedTimes(articles)
    return [
      {
        ...event,
        day:
          times.length > 0 ? localDay(new Date(Math.min(...times))) : event.day,
        lead,
        articles: rest,
        headline: leadReadable ? event.headline : null,
        counts: undefined,
      },
    ]
  })
  if (events.length === 0) return null
  const lead = readable(story.lead)
    ? story.lead
    : (events.find(event => event.lead?.title)?.lead ?? events[0].lead)
  const times = publishedTimes(
    events.flatMap(event =>
      (event.lead ? [event.lead] : []).concat(event.articles),
    ),
  )
  const seen =
    times.length > 0 && 'firstSeen' in story
      ? {
          firstSeen: new Date(Math.min(...times)).toISOString(),
          lastSeen: new Date(Math.max(...times)).toISOString(),
        }
      : {}
  return {...story, lead, events, ...seen}
}

/** Whether a Bluesky post is written in one of the reader's languages. */
export function isReadablePost(
  post: {record: unknown},
  languages: readonly string[],
  {untagged = false}: {untagged?: boolean} = {},
): boolean {
  if (languages.length === 0) return true
  const langs = (post.record as {langs?: unknown})?.langs
  if (!Array.isArray(langs) || langs.length === 0) return untagged
  return langs.some(
    lang => typeof lang === 'string' && isReadable(lang, languages),
  )
}
