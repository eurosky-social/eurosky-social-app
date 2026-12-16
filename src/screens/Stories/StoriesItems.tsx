import {SectionColumn} from '#/components/news/section'
import {type DutchThread} from '#/features/news/dutch/types'
import {type StoryCardModel, toStoryCardModel} from '#/features/stories/card'
import {
  StoriesCaughtUp,
  StoriesEmpty,
  StoriesError,
  StoriesIncomplete,
  StoriesLoading,
} from '#/features/stories/components/StoriesMessage'
import {StoryGroupSection} from '#/features/stories/components/StoryGroup'
import {type StoryGroup, type StoryGroupId} from '#/features/stories/groups'

/** One entry of the Stories tab's list. */
export type StoriesListItem =
  | {
      type: 'group'
      key: string
      id: StoryGroupId
      cards: StoryCardModel[]
      showHeading: boolean
      /** Position among the theme groups, for alternating layouts. */
      themeIndex: number
    }
  | {
      type: 'loading'
      key: string
      /** True once the stories have taken a while: the service is slow. */
      slow?: boolean
    }
  | {type: 'caughtUp'; key: string}
  | {type: 'empty'; key: string}
  | {type: 'error'; key: string; error: unknown}
  /** The end of the list when some groups failed to load. */
  | {type: 'incomplete'; key: string; error: unknown}

/**
 * The tab's groups as list entries, each story as its reader sees it. More
 * stories shows its heading once, above its first block.
 */
export function storyGroupItems(
  groups: StoryGroup[],
  contentLanguages: readonly string[],
  themeName?: (slug: string) => string,
): StoriesListItem[] {
  const items: StoriesListItem[] = []
  let moreShown = false
  let themeIndex = 0
  for (const [index, group] of groups.entries()) {
    const cards = group.stories
      .map((story: DutchThread) =>
        toStoryCardModel(story, contentLanguages, themeName),
      )
      .filter((card): card is StoryCardModel => !!card)
    if (cards.length === 0) continue
    const isMore = group.id.kind === 'more'
    items.push({
      type: 'group',
      key: `group-${index}`,
      id: group.id,
      cards,
      showHeading: !isMore || !moreShown,
      themeIndex,
    })
    if (isMore) moreShown = true
    if (group.id.kind === 'theme') themeIndex++
  }
  return items
}

export function StoriesItem({
  item,
  onRetry,
}: {
  item: StoriesListItem
  onRetry: () => void
}) {
  switch (item.type) {
    case 'group':
      return (
        <SectionColumn spaced>
          <StoryGroupSection
            id={item.id}
            cards={item.cards}
            themeIndex={item.themeIndex}
            showHeading={item.showHeading}
            showMore={item.id.kind !== 'more'}
          />
        </SectionColumn>
      )
    case 'loading':
      return (
        <SectionColumn>
          <StoriesLoading slow={item.slow} />
        </SectionColumn>
      )
    case 'incomplete':
      return (
        <SectionColumn>
          <StoriesIncomplete error={item.error} onRetry={onRetry} />
        </SectionColumn>
      )
    case 'caughtUp':
      return (
        <SectionColumn>
          <StoriesCaughtUp />
        </SectionColumn>
      )
    case 'empty':
      return (
        <SectionColumn>
          <StoriesEmpty />
        </SectionColumn>
      )
    case 'error':
      return (
        <SectionColumn>
          <StoriesError error={item.error} onRetry={onRetry} />
        </SectionColumn>
      )
  }
}
