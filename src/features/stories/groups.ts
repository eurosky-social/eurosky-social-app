import {type DutchThread} from '#/features/news/dutch/types'
import {rankByImportance} from './score'

/** Stories a group lays out: a hero, a band of two, a band of three, four rows. */
export const GROUP_SIZE = 10
/** A theme group with fewer stories left than this is skipped. */
export const MIN_THEME_GROUP = 3

/** Where a group's "More →" leads, and what it reads. */
export type StoryGroupId =
  | {kind: 'biggest'}
  | {kind: 'discussed'}
  | {kind: 'theme'; slug: string}
  | {kind: 'more'}

export type StoryGroup = {
  id: StoryGroupId
  stories: DutchThread[]
}

/**
 * One group's stories: the source's stories not shown yet, by importance,
 * up to `size`. Marks the ones it takes as shown.
 */
export function takeGroup(
  stories: readonly DutchThread[],
  shown: Set<string>,
  {size = GROUP_SIZE, now = Date.now()}: {size?: number; now?: number} = {},
): DutchThread[] {
  const fresh = stories.filter(story => !shown.has(story.key))
  const taken = rankByImportance(fresh, now).slice(0, size)
  for (const story of taken) shown.add(story.key)
  return taken
}

/**
 * The Stories tab, top to bottom: Top stories, Most discussed, one group per
 * theme (themes with the most stories first, as given), then More stories,
 * the rest of Top stories in pages of ten. A story appears once; a theme
 * group left with fewer than three is skipped. Groups whose source has not
 * loaded yet are `undefined` in the input and end the list there, so groups
 * never reorder as later ones arrive.
 */
export function buildStoryGroups({
  biggest,
  discussed,
  themes,
  now = Date.now(),
}: {
  /** Every page of Top stories loaded so far, in order. */
  biggest: readonly DutchThread[] | undefined
  discussed: readonly DutchThread[] | undefined
  /**
   * Theme groups in order; `stories` undefined while loading, the whole list
   * undefined while the themes themselves load.
   */
  themes:
    | readonly {slug: string; stories: readonly DutchThread[] | undefined}[]
    | undefined
  now?: number
}): {groups: StoryGroup[]; complete: boolean} {
  const shown = new Set<string>()
  const groups: StoryGroup[] = []
  if (!biggest) return {groups, complete: false}

  /* Rank only the first page: later pages are More stories. */
  const firstPage = biggest.slice(0, 20)
  const top = takeGroup(firstPage, shown, {now})
  if (top.length > 0) groups.push({id: {kind: 'biggest'}, stories: top})

  if (!discussed) return {groups, complete: false}
  const talked = takeGroup(discussed, shown, {now})
  if (talked.length > 0) groups.push({id: {kind: 'discussed'}, stories: talked})

  if (!themes) return {groups, complete: false}
  for (const theme of themes) {
    if (!theme.stories) return {groups, complete: false}
    const fresh = theme.stories.filter(story => !shown.has(story.key))
    if (fresh.length < MIN_THEME_GROUP) continue
    groups.push({
      id: {kind: 'theme', slug: theme.slug},
      stories: takeGroup(fresh, shown, {now}),
    })
  }

  /* More stories keeps the service's order: it is the tail of its ranking. */
  const rest = biggest.filter(story => !shown.has(story.key))
  for (let i = 0; i < rest.length; i += GROUP_SIZE) {
    groups.push({id: {kind: 'more'}, stories: rest.slice(i, i + GROUP_SIZE)})
  }
  return {groups, complete: true}
}
