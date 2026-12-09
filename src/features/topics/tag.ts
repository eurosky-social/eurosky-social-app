import {countGraphemes, splitGraphemes} from 'unicode-segmenter/grapheme'

/*
 * The topic tag: one entry in a post's `tags`, "social.eurosky.topic:<topic>".
 * Port of the topics service's `src/topic.ts` (github.com/eurosky-social/topics,
 * docs/topic-tag.md). Keep the two alike: the service groups posts by the
 * same key, and its tests use the same examples.
 */

export const TOPIC_TAG_PREFIX = 'social.eurosky.topic:'

/**
 * What writers may put after the prefix. The post lexicon allows 64 graphemes
 * per tag and the prefix takes 21.
 */
export const TOPIC_MAX_GRAPHEMES = 40

/** The post lexicon's limits for one entry of `tags`. */
export const TAG_MAX_GRAPHEMES = 64
export const TAG_MAX_BYTES = 640

/** Characters as people see them, emoji sequences counting as one. */
export function graphemeLength(text: string): number {
  return countGraphemes(text)
}

/** The first `max` graphemes of `text`. */
export function firstGraphemes(text: string, max: number): string {
  let out = ''
  let n = 0
  for (const grapheme of splitGraphemes(text)) {
    if (n === max) break
    out += grapheme
    n += 1
  }
  return out
}

/** A string's length in UTF-8, which is what a lexicon's `maxLength` counts. */
export function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length
}

/*
 * Control characters (newlines, tabs) count as spaces; invisible format
 * characters (zero-width spaces, direction overrides) go, except the
 * zero-width joiner emoji sequences are made of.
 */
const CONTROL = /\p{Cc}/gu
const INVISIBLE = /(?!‍)\p{Cf}/gu

/** A topic as people should see it: NFKC, one space between words, no leading "#". */
export function cleanTopic(input: string): string {
  return input
    .normalize('NFKC')
    .replace(CONTROL, ' ')
    .replace(INVISIBLE, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/^#+/u, '')
    .trim()
}

/*
 * Punctuation, separators and whitespace drop out of the key, so that
 * spellings people would call the same topic match: "Women's Health" =
 * #WomensHealth, "Industry 4.0" = #Industry40.
 */
const NOT_IN_KEY = /[\p{P}\p{Z}\s]/gu

/**
 * The key posts are grouped by: the cleaned topic in lower case, without
 * punctuation and spaces. Lower-casing can leave a string that is no longer
 * NFKC (Turkish İ), so it is normalized again.
 */
export function topicKey(topic: string): string {
  return cleanTopic(topic)
    .toLowerCase()
    .normalize('NFKC')
    .replace(NOT_IN_KEY, '')
}

export type Topic = {
  /** As spelled, cleaned. */
  display: string
  key: string
}

/**
 * The topic in a tags entry, or null when the entry is not a usable topic
 * tag. Readers accept anything that fits in a tag; only writers keep to
 * `TOPIC_MAX_GRAPHEMES`.
 */
export function parseTopicTag(tag: unknown): Topic | null {
  if (typeof tag !== 'string' || !tag.startsWith(TOPIC_TAG_PREFIX)) return null
  if (
    utf8Length(tag) > TAG_MAX_BYTES ||
    graphemeLength(tag) > TAG_MAX_GRAPHEMES
  ) {
    return null
  }
  const display = cleanTopic(tag.slice(TOPIC_TAG_PREFIX.length))
  const key = topicKey(display)
  if (!display || !key) return null
  return {display, key}
}

/** The topic named by the first usable topic tag of a post's `tags`. */
export function topicOfTags(tags: unknown): Topic | null {
  if (!Array.isArray(tags)) return null
  for (const tag of tags) {
    const topic = parseTopicTag(tag)
    if (topic) return topic
  }
  return null
}

export class TopicError extends Error {
  readonly code: 'EmptyTopic' | 'TopicTooLong'
  constructor(code: 'EmptyTopic' | 'TopicTooLong', message: string) {
    super(message)
    this.code = code
  }
}

/**
 * The tags entry for a topic someone typed. Throws a `TopicError` when it is
 * empty or too long.
 */
export function encodeTopicTag(input: string): string {
  const display = cleanTopic(input)
  if (!display || !topicKey(display)) {
    throw new TopicError(
      'EmptyTopic',
      'a topic needs at least one letter, digit or emoji',
    )
  }
  const tag = `${TOPIC_TAG_PREFIX}${display}`
  if (
    graphemeLength(display) > TOPIC_MAX_GRAPHEMES ||
    utf8Length(tag) > TAG_MAX_BYTES
  ) {
    throw new TopicError(
      'TopicTooLong',
      `a topic has at most ${TOPIC_MAX_GRAPHEMES} characters`,
    )
  }
  return tag
}

/**
 * The tags entry for a known topic's spelling, shortened to what a tag holds
 * (a spelling that came from a long hashtag may not fit).
 */
export function topicTagFor(display: string): string {
  let keep = TOPIC_MAX_GRAPHEMES
  let tag = `${TOPIC_TAG_PREFIX}${firstGraphemes(display, keep).trim()}`
  while (keep > 1 && utf8Length(tag) > TAG_MAX_BYTES) {
    keep -= 1
    tag = `${TOPIC_TAG_PREFIX}${firstGraphemes(display, keep).trim()}`
  }
  return tag
}

/**
 * The tags entry a post gets for the topic in the composer: cleaned, and
 * shortened to fit. Undefined when there is no usable topic.
 */
export function topicTagOf(topic: string): string | undefined {
  const display = cleanTopic(topic)
  if (!display || !topicKey(display)) return undefined
  return topicTagFor(display)
}
