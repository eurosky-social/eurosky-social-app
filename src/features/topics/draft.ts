import {type RichText} from '@bsky/sdk/richtext'

import {cleanTopic, firstGraphemes, TOPIC_MAX_GRAPHEMES, topicKey} from './tag'

/** The topic of a thread being written; it goes on the first post. */
export type TopicDraft = {
  /**
   * As it shows in the composer, typed or taken from a hashtag. Cleaned when
   * the post is written. Empty for none.
   */
  value: string
  /**
   * Whether the topic still follows the first hashtag of the first post. True
   * until the writer types, picks or clears a topic.
   */
  followsHashtag: boolean
}

/** A thread with no topic yet, waiting for a hashtag to suggest one. */
export const NEW_TOPIC_DRAFT: TopicDraft = {value: '', followsHashtag: true}

/**
 * The first hashtag of a post's text, without "#". Cashtags ("$EUR") are tag
 * facets too, but they name a ticker, not a topic.
 */
export function firstHashtag(richtext: RichText): string | undefined {
  for (const segment of richtext.segments()) {
    const tag = segment.tag?.tag
    if (tag && !tag.startsWith('$')) return tag
  }
  return undefined
}

/**
 * The topic once the first post's text changed: while the topic follows the
 * hashtag, it is the first hashtag (the hashtag stays in the text, so readers
 * on other apps still see it). A topic the writer chose is kept, and so is a
 * known spelling of the same hashtag ("Photo of the Day" for
 * #PhotoOfTheDay).
 */
export function followFirstHashtag(
  draft: TopicDraft,
  richtext: RichText,
): TopicDraft {
  if (!draft.followsHashtag) return draft
  const hashtag = firstHashtag(richtext)
  const value = hashtag ? cleanTopic(hashtag) : ''
  if (value && draft.value && topicKey(value) === topicKey(draft.value)) {
    return draft
  }
  if (value === draft.value) return draft
  return {value, followsHashtag: true}
}

/**
 * The topic once the topics service named an existing topic: a topic taken
 * from a hashtag takes the spelling most people chose, if it is the same
 * topic. A topic the writer chose is kept as typed.
 */
export function withKnownSpelling(
  draft: TopicDraft,
  displayName: string,
): TopicDraft {
  if (!draft.followsHashtag || !draft.value) return draft
  if (topicKey(draft.value) !== topicKey(displayName)) return draft
  if (draft.value === displayName) return draft
  return {...draft, value: displayName}
}

/**
 * The topic once the thread starts with one: started from a topic's page, or
 * from a feed the topics service names the topic of (a home feed, or a feed's
 * own page). It starts with that topic, as the writer's choice, so hashtags
 * no longer change it. A topic the writer already typed, picked or cleared is
 * kept.
 */
export function withStartingTopic(
  draft: TopicDraft,
  displayName: string,
): TopicDraft {
  if (!draft.followsHashtag) return draft
  const value = firstGraphemes(
    cleanTopic(displayName),
    TOPIC_MAX_GRAPHEMES,
  ).trim()
  if (!topicKey(value)) return draft
  return chosenTopic(value)
}

/** The topic the writer typed, picked or cleared: hashtags no longer change it. */
export function chosenTopic(value: string): TopicDraft {
  return {value, followsHashtag: false}
}
