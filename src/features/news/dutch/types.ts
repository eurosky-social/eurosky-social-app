/**
 * The Dutch labeler's consumer API, as much of it as the news hub reads.
 *
 * Mirrors the service's OpenAPI document rather than the whole of it: the
 * fields below are the ones the explore spread renders or ranks by. Fields the
 * service sends that nothing here reads are deliberately absent, so adding a
 * read is a visible change.
 *
 * The service models the news itself - it clusters articles into stories,
 * assigns each a theme, and matches Bluesky posts to them - so these types are
 * the shape of an answer, not of raw feed data. See ./README.md for how that
 * lands on the page.
 */

/** A section of the news, curated in the pipeline. Every story has exactly one. */
export interface DutchTheme {
  slug: string
  name: string
  nameNl: string
  description: string | null
  counts: {
    stories: number
    recurring: number
    posts: number
    articles: number
  }
}

/**
 * A label value: the language (`dutch`) or a province (`nl-utrecht`). A story
 * is in a category when an article or post of it carries that label.
 */
export interface DutchCategory {
  val: string
  name: string
  description: string | null
  kind: 'language' | 'province'
  counts: {
    articles: number
    posts: number
    stories: number
  }
}

/**
 * An outlet as the threads API names it: by slug, with its Bluesky account and
 * country where the service knows them.
 */
export interface DutchOutlet {
  slug: string
  did: string | null
  name: string | null
  /** ISO 3166-1 alpha-2, lower case (`gb` for the UK). */
  country: string | null
  /** ISO 639-1. */
  language?: string | null
}

/** One article of a thread. `uri` is the article URL, and its label subject. */
export interface DutchArticle {
  uri: string
  title: string | null
  summary: string | null
  imageUrl: string | null
  publishedAt: string
  outlet: DutchOutlet | null
  siteUrl: string | null
  /** The outlet's province slug, when it is a regional broadcaster. */
  province: string | null
  /** ISO 639-1, the article's own or its feed's. */
  lang: string | null
  labels: string[]
  /** From an outlet the read boosted. Only sent when it boosted some. */
  boosted?: boolean
  /** The outlet's own Bluesky post announcing it, when the service knows it. */
  postUri?: string | null
}

/**
 * A Bluesky post the service matched to an event: by a link to one of its
 * articles (`link`), or by its text carrying the event's terms (`keywords`).
 * Only these fields: the author's name, avatar, counts and media come from a
 * Bluesky lookup of `uri`.
 */
export interface DutchEventPost {
  /** The at:// URI of the post. */
  uri: string
  did: string
  handle: string | null
  text: string
  createdAt: string
  how: 'link' | 'keywords' | null
}

/** A topic a thread or event carries, with the share of articles carrying it. */
export interface DutchTopicShare {
  slug: string
  articles: number
  share: number
}

/** Who covered a thread, by country and by language. */
export interface DutchCoverage {
  byCountry?: {country: string; outlets: number; articles: number}[]
  byLanguage?: {language: string; outlets: number; articles: number}[]
}

/**
 * The fit state of a thread or event key: `open` in the active fit, else the
 * key's last row.
 */
export type DutchKeyState = 'open' | 'closed' | 'superseded'

/**
 * One day's burst of a thread: its lead article and a few more. Lists carry
 * the lead, up to three more articles and up to four posts; a single thread
 * or event carries them all.
 */
export interface DutchEvent {
  key: string
  /** The local day of its first article, `YYYY-MM-DD`. */
  day: string
  lead: DutchArticle | null
  /** The others, closest to the centre first. */
  articles: DutchArticle[]
  /** The title of the article closest to its centre. */
  headline?: string | null
  /** Articles clustered into it. */
  size?: number
  /** How far its size stands above the usual for lookalike articles. */
  burst?: number
  counts?: {posts: number; articles: number; outlets: number}
  /** Link matches first, then keyword matches. */
  posts?: DutchEventPost[]
  threadKey?: string
  state?: DutchKeyState
  firstSeen?: string | null
  lastSeen?: string | null
}

/**
 * An event key that left before the service kept its rows: what it was in
 * its last fit, without articles or posts.
 */
export interface DutchArchivedEvent {
  key: string
  threadKey?: string
  state: 'archived'
  archivedAt: string
  day?: string
  headline?: string | null
  size?: number
  outlets?: number
}

/**
 * A thread: the events of one subject linked across days, which is what the
 * service serves as the stories of the news view. `story` is one subject;
 * `recurring` is a kind of event reported all along, which reads as a standing
 * department rather than as news.
 */
export interface DutchThread {
  id: number
  /** Stable across fits, unlike `id`: what a link should carry. */
  key: string
  scope: string
  kind: 'story' | 'recurring'
  /** Title of the lead article. */
  headline: string | null
  /** Slug of the theme it belongs to; null when no theme was near enough. */
  theme: string | null
  counts: {
    events: number
    posts: number
    articles: number
    outlets: number
  }
  /** Province label value -> articles and posts of the thread carrying it. */
  provinces: Record<string, number>
  /** The countries of the outlets that covered it. */
  countries: string[]
  /** The languages of its articles. */
  languages: string[]
  firstSeen: string | null
  lastSeen: string | null
  /** Null when the thread's articles have aged out of the archive. */
  lead: DutchArticle | null
  /**
   * With `lang` asked for: the thread's lead article in one of those
   * languages, a boosted outlet's first, null when it has none. Absent
   * otherwise.
   */
  leadIn?: DutchArticle | null
  /** Most recent first, each with a few of its articles. */
  events: DutchEvent[]
  /**
   * A boosted outlet's article leads one of its events. Only sent when the
   * read boosted some outlets.
   */
  boosted?: boolean
  /** The topics most of its articles carry, most carried first. */
  topics?: DutchTopicShare[]
  coverage?: DutchCoverage
  /** `open` in the active fit; `closed` once its key has left it. */
  state?: DutchKeyState
  /** When superseded, the key that took it over. */
  supersededBy?: string | null
  closedAt?: string | null
}

/**
 * A thread key that left before the service kept its rows: its headline and
 * its events by key, with no articles or posts left.
 */
export interface DutchArchivedThread {
  key: string
  scope: string
  state: 'archived'
  archivedAt: string
  kind?: 'story' | 'recurring'
  headline?: string | null
  theme?: string | null
  firstDay?: string
  lastDay?: string
  articles?: number
  outlets?: number
  events?: {
    key: string
    day: string
    headline: string | null
    size: number
    outlets: number
  }[]
}

/** Sent when the key asked for was taken over: `to` answers for `from` now. */
export interface DutchSuperseded {
  from: string
  to: string
}

/** The service's active fit of a scope. */
export type DutchModel = {id: number; fittedAt: string; active: boolean}

export interface DutchThreadsResponse {
  /** Null when nothing has been fitted yet; `threads` is then empty. */
  model: DutchModel | null
  total: number
  limit: number
  offset: number
  threads: DutchThread[]
}

/** `/api/threads/{key}`: one thread with every event in full. */
export interface DutchThreadResponse {
  /** The fit the thread belongs to, which need not be the active one. */
  model: DutchModel | null
  thread: DutchThread
}

/**
 * `/api/threads/{key}` as the news app reads it: the thread, or the archived
 * snapshot of a key that left before rows were kept, followed to its
 * successor when another thread took it over.
 */
export interface DutchStoryResponse {
  model: DutchModel | null
  thread: DutchThread | DutchArchivedThread
  supersededBy?: DutchSuperseded
}

/** `/api/events/{key}`: one event with every article and every post. */
export interface DutchEventResponse {
  model: DutchModel | null
  event: DutchEvent | DutchArchivedEvent
  supersededBy?: DutchSuperseded
}

/**
 * `/api/articles?uri=`: where an article sits in the active fit. `pending`
 * means it arrived after the fit; in no event and not pending, it was fitted
 * and left alone.
 */
export interface DutchArticleLookup {
  uri: string
  /** Whether the address is in the service's archive at all. */
  known: boolean
  title?: string | null
  publishedAt?: string
  lang?: string | null
  postUri?: string | null
  outlet?: DutchOutlet | null
  pending: boolean
  event: {
    id: number | null
    key: string
    state?: 'closed' | 'superseded' | 'archived'
    day: string
    name?: string
    counts?: {articles: number; outlets: number}
  } | null
  thread: {
    id: number | null
    key: string
    state?: 'closed' | 'superseded' | 'active' | 'archived'
    kind: 'story' | 'recurring'
    name?: string
    headline: string | null
    theme: string | null
    counts?: {articles: number; outlets: number}
  } | null
  /** Topic slugs the article carries, nearest first. */
  topics: string[]
}

export interface DutchArticleLookupResponse {
  scope: string
  model: DutchModel | null
  article: DutchArticleLookup
}

export interface DutchThemesResponse {
  themes: DutchTheme[]
}

export interface DutchCategoriesResponse {
  categories: DutchCategory[]
}

/**
 * Sort orders of `/api/threads` the page uses. `burst` is the service's own
 * ranking of the news; `here` ranks by the outlets in the `country` asked for.
 */
export type DutchThreadSort =
  'burst' | 'latest' | 'coverage' | 'here' | 'discussed'

/**
 * An outlet as `/api/outlets` lists it: who publishes, with the domains its
 * articles come from. `slug` is what the news settings store and what
 * `/api/threads?outlet=` filters by.
 */
export interface DutchOutletListing {
  slug: string
  did: string | null
  name: string
  /** ISO 3166-1 alpha-2, lower case. */
  country: string | null
  /** ISO 639-1. */
  language: string | null
  /** Free text: public broadcaster, national daily, regional, specialist... */
  kind: string | null
  domains: string[]
  /** How many of its articles the service holds. */
  articles: number
  /**
   * What it covers: theme slug -> the current stories it ran an article in.
   * Themes it covered none of are absent. Unset from a service older than the
   * field, which says nothing either way.
   */
  themes?: Record<string, number>
  sources?: {
    /**
     * Bluesky accounts that are the outlet's: its own and the tracked repos
     * the service files under it - its desks and journalists.
     */
    accounts: string[]
  }
}

export interface DutchOutletsResponse {
  outlets: DutchOutletListing[]
}

/**
 * `/api/outlets/{ref}`: one outlet, by slug or DID. Without the article count,
 * and without `themes`, which only the list tallies.
 */
export interface DutchOutletResponse {
  outlet: DutchOutletDetail
}

/** An outlet as `/api/outlets/{ref}` answers it, or as the list does. */
export type DutchOutletDetail = Omit<DutchOutletListing, 'articles'>

/** One of an outlet's own articles, with the story it is in, if any yet. */
export interface DutchOutletArticle extends DutchArticle {
  /** The thread of the scope's active fit it is in; null until it is placed. */
  thread: {key: string; scope: string} | null
}

/** `/api/outlets/{ref}/articles`: a page of an outlet's articles, latest first. */
export interface DutchOutletArticlesResponse {
  hasMore: boolean
  articles: DutchOutletArticle[]
}
