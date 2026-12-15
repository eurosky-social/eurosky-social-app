/**
 * Build-level switch for topics: the composer's topic field, the topic shown
 * after a post's author, and the topic page. Off unless the build sets
 * `EXPO_PUBLIC_ENABLE_TOPICS=true`.
 *
 * With the switch off a post's topic tag stays invisible, as it is in
 * Bluesky's app.
 */
export const TOPICS_ENABLED = process.env.EXPO_PUBLIC_ENABLE_TOPICS === 'true'

/**
 * The topics service (github.com/eurosky-social/topics): type-ahead for the composer, a topic's
 * name and counts, and its posts. Asked without signing in: the answers are
 * public and the same for everyone.
 */
export const TOPICS_SERVICE_URL =
  process.env.EXPO_PUBLIC_TOPICS_URL || 'https://topics.eurosky.tech'
