import {type AppLanguage} from '#/locale/languages'

/** Text the dataset carries in both launch languages. */
export type Localized = {en: string; de: string}

/** A BCP 47 tag: a base code such as `de`, or a regional one such as `pt-PT`. */
export type LangCode = string

/** An IPTC Media Topic code, e.g. `medtop:11000000`. */
export type TopicCode = `medtop:${string}`

/**
 * `global`, a UN M49 area (`m49:150`), an ISO 3166-1 country (`iso:DE`), an
 * ISO 3166-2 region (`iso:DE-BY`) or a GeoNames city (`geonames:2867714`).
 */
export type PlaceId = string

export type PlaceKind = 'global' | 'worldRegion' | 'country' | 'region' | 'city'

export type AccountKind =
  'publisher' | 'journalist' | 'commentator' | 'explainer' | 'expert'

export type StepId =
  'appLanguage' | 'newsLanguages' | 'topics' | 'places' | 'follows'

/** Which starting point the prototype simulates. */
export type Persona = 'new' | 'social'

export type NewsLanguage = {
  code: LangCode
  nativeName: string
  englishName: string
}

export type Topic = {
  code: TopicCode
  shortLabel: Localized
  officialLabel: Localized
  /** 1 is the most popular; also the display order. */
  popularity: number
  /** Countries where the topic gets a “Popular in …” tag. */
  popularIn: PlaceId[]
  trending: boolean
}

export type Place = {
  id: PlaceId
  kind: PlaceKind
  name: Localized & {native?: string}
  parentId?: PlaceId
  /** Cities only. */
  lat?: number
  /** Cities only. */
  lon?: number
}

export type FakeAccount = {
  did: string
  handle: string
  displayName: string
  kind: AccountKind
  /** The outlet a person writes for; publishers omit it. */
  affiliation?: string
  topics: TopicCode[]
  places: PlaceId[]
  languages: LangCode[]
  followerCount: number
  followedByCount: number
  latestHeadline: Partial<Record<LangCode, string>>
}

export type FakeStory = {
  id: string
  authorDid: string
  topic: TopicCode
  placeId: PlaceId
  language: LangCode
  headline: string
  standfirst: string
  createdAt: string
  /** 0–100; higher comes first in Top stories. */
  score: number
  hasImage: boolean
}

/** What the device tells us without asking. */
export type DeviceSignals = {
  languageTags: string[]
  regionCodes: string[]
  timeZone?: string
}

export type Selection = {
  appLanguage: AppLanguage
  /** In the order they were tapped. */
  newsLanguages: LangCode[]
  /** In the order they were tapped. */
  topics: TopicCode[]
  /** In the order they were tapped. */
  places: PlaceId[]
  /** Simulated new follows, by DID. */
  follows: string[]
}

export type MatchReason =
  | {kind: 'topic'; code: TopicCode}
  | {kind: 'place'; id: PlaceId}
  | {kind: 'language'; code: LangCode}

export type SuggestedAccount = {
  account: FakeAccount
  reasons: MatchReason[]
  score: number
  following: boolean
}

export type SuggestionGroup = {
  id: string
  kind: 'topic' | 'place'
  /** The topic code or place id the group is for. */
  key: string
  accounts: SuggestedAccount[]
}

export type InlinePrompt =
  | {id: string; kind: 'addTopic'; topic: TopicCode; afterSectionId: string}
  | {id: string; kind: 'addPlace'; placeId: PlaceId; afterSectionId: string}
  | {id: string; kind: 'follow'; did: string; afterSectionId: string}

export type ForYouSection = {
  id: string
  kind: 'top' | 'topic' | 'place' | 'follows' | 'latest'
  /** The topic code or place id of a `topic` or `place` section. */
  key?: string
  stories: FakeStory[]
}
