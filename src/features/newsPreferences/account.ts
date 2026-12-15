import {ALL_TOPICS} from '#/features/newsFeed/sources'
import {
  makeDefaultNewsFeedPrefs,
  type NewsFeedPrefs,
} from '#/features/newsFeed/state/prefs'
import {DEFAULT_NEWS_PREFERENCES, type NewsPreferences} from './types'

/**
 * Moving the reader's news preferences between this app's shape and the
 * account's private `app.bsky.news.prefs` preference, which the news feed
 * shares. Topics and languages are the same fields for both.
 */

/** Whether the account's prefs hold any of the choices this app makes. */
export function hasNewsChoices(prefs: NewsFeedPrefs | null | undefined) {
  return (
    !!prefs &&
    (prefs.onboarded !== undefined ||
      prefs.places !== undefined ||
      prefs.home !== undefined ||
      prefs.name !== undefined ||
      prefs.welcomed !== undefined)
  )
}

/** The reader's preferences, read from the account's prefs. */
export function fromAccount(prefs: NewsFeedPrefs): NewsPreferences {
  return {
    ...DEFAULT_NEWS_PREFERENCES,
    home: prefs.home,
    places: prefs.places ?? [],
    languages: prefs.languages,
    // "All topics" is the news feed's own setting, not a topic.
    topics: prefs.topics.filter(topic => topic !== ALL_TOPICS),
    name: prefs.name,
    onboarded: prefs.onboarded,
    welcomed: prefs.welcomed,
  }
}

/**
 * The account's prefs with the reader's preferences written in, keeping
 * everything else the news feed stores there.
 */
export function toAccount(
  preferences: NewsPreferences,
  base: NewsFeedPrefs | null | undefined,
): NewsFeedPrefs {
  return {
    ...(base ?? makeDefaultNewsFeedPrefs()),
    home: preferences.home,
    places: preferences.places,
    languages: preferences.languages,
    topics: preferences.topics,
    name: preferences.name,
    onboarded: preferences.onboarded,
    welcomed: preferences.welcomed,
  }
}
