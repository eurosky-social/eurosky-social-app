/**
 * What the reader told us about the news they want, from onboarding and
 * "Change what's in Today". One model for Today, Stories and Publications.
 *
 * Places use the ids in `places.ts`: `g` (global news), `eu` (the European
 * Union), `c:<continent>`, or an ISO 3166-1 alpha-2 country code in lower
 * case. Topics are the news service's theme slugs. Followed publications are
 * real Bluesky follows of their accounts, so they are not stored here.
 * `account.ts` says how all of this is saved on the account.
 */
export type NewsPreferences = {
  /**
   * The places the reader wants news from, in the order added. There is no
   * separate home any more (Barry, 2026-12-18): a country saved by the old
   * "Where do you live?" is the first place, and stays the account's home
   * interest for Mu Social until the reader takes it out.
   */
  places: string[]
  /** ISO 639-1 codes of the languages the reader reads news in. */
  languages: string[]
  /** Theme slugs the reader wants more of. */
  topics: string[]
  /*
   * No name: Today greets the reader by their Bluesky display name
   * (EUR-847).
   */
  /**
   * How the first run ended: `done` after choosing something, `skipped` when
   * the reader went to Today without choosing anything. Undefined until then.
   */
  onboarded?: 'done' | 'skipped'
  /** The welcome on Today has been seen, so it no longer shows. */
  welcomed?: boolean
}

/**
 * A new reader starts with no places and no languages: nothing is chosen for
 * them. The EU and their own languages are offered as suggestions instead.
 */
export const DEFAULT_PLACES: readonly string[] = []

/** See DEFAULT_PLACES. */
export const DEFAULT_LANGUAGES: readonly string[] = []

export const DEFAULT_NEWS_PREFERENCES: NewsPreferences = {
  places: [...DEFAULT_PLACES],
  languages: [...DEFAULT_LANGUAGES],
  topics: [],
}
