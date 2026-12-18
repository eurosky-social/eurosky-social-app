/**
 * What the news cards show. Plain data, so the cards don't depend on where it
 * came from: the Stories features map the news service's answers into these.
 */

/** A news outlet, as its byline and logo need it. */
export type NewsOutlet = {
  slug?: string
  name: string | null
  /** The outlet's Bluesky account, for its logo. */
  did?: string | null
  /** ISO 3166-1 alpha-2, any case. */
  country?: string | null
}

/** How big a card is drawn: the slot a section layout gives it. */
export type NewsCardSize = 'large' | 'medium' | 'small' | 'list'

/** A news story: many outlets' articles on the same news. */
export type StoryCardData = {
  key: string
  /** The story page's address. */
  href: string
  /** The reader's-language headline, else the story's. */
  headline: string
  /** The headline article's picture, else another outlet's. */
  imageUrl: string | null
  /** The outlet of the headline article: its logo stands in for a picture. */
  outlet: NewsOutlet | null
  outlets: number
  countries: number
  /** Posts that link to or talk about it. */
  mentions: number
  /** The theme's display name. */
  theme: string | null
  lastSeen: string | null
  /** A few outlets that covered it, the headline's first. */
  outletNames: string[]
  /** Outlets beyond `outletNames`. */
  moreOutlets: number
  /** Other outlets' headlines on the same story, for the large card. */
  siblings: {outlet: NewsOutlet | null; title: string; uri: string}[]
}

/** One article, wherever it links to. */
export type LinkCardData = {
  uri: string
  /** Where the card leads: the in-app article page. */
  href: string
  title: string
  summary?: string | null
  imageUrl?: string | null
  outlet: NewsOutlet | null
  /** ISO 639-1. */
  lang?: string | null
  publishedAt?: string | null
}

/*
 * HOOK(live): nothing produces kind 'live' or `viewers` yet; VideoCard draws
 * them only in the dev component sheet. Needs a live-stream or live-coverage
 * source.
 */
/** A video, a short (vertical) video or a live stream. */
export type VideoCardData = {
  key: string
  href: string
  kind: 'video' | 'short' | 'live'
  title: string
  thumbnail: string | null
  channel: {name: string; avatar?: string | null}
  /** Only when known: Bluesky doesn't say how long a video is. */
  durationSeconds?: number | null
  /** Live streams: how many are watching, when known. */
  viewers?: number | null
  /** When it was posted, or when the live stream began. */
  at?: string | null
}

/** The top of a story page. */
export type StoryHeaderData = {
  headline: string
  imageUrl: string | null
  summary: string | null
  /** The theme's display name. */
  theme: string | null
  firstSeen: string | null
  lastSeen: string | null
}
