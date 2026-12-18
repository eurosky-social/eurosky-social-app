import {type DutchThread} from '#/features/news/dutch/types'

const HOUR_MS = 60 * 60 * 1000

/** Importance halves for every this many hours since the story's latest article. */
export const IMPORTANCE_HALF_LIFE_HOURS = 24

/**
 * How important a story is now: its coverage times its conversation, halved
 * for every 24 hours since its latest article, so today's news leads.
 *
 * `outlets × log₂(2 + posts) × ½^(hours since lastSeen ÷ 24)`
 *
 * A story with no `lastSeen` has aged out of the archive and scores 0. A
 * `lastSeen` ahead of `now` (clock skew) counts as now.
 */
export function importanceScore(
  story: Pick<DutchThread, 'counts' | 'lastSeen'>,
  now: number = Date.now(),
): number {
  if (!story.lastSeen) return 0
  const lastSeen = Date.parse(story.lastSeen)
  if (Number.isNaN(lastSeen)) return 0
  const hours = Math.max(0, now - lastSeen) / HOUR_MS
  const outlets = Math.max(0, story.counts.outlets)
  const posts = Math.max(0, story.counts.posts)
  return (
    outlets *
    Math.log2(2 + posts) *
    Math.pow(0.5, hours / IMPORTANCE_HALF_LIFE_HOURS)
  )
}

/**
 * Stories by importance, most important first. Equal scores keep the order
 * they came in, which is the service's own ranking.
 */
export function rankByImportance<
  T extends Pick<DutchThread, 'counts' | 'lastSeen'>,
>(stories: readonly T[], now: number = Date.now()): T[] {
  return stories
    .map((story, index) => ({story, index, score: importanceScore(story, now)}))
    .sort((x, y) => y.score - x.score || x.index - y.index)
    .map(({story}) => story)
}
