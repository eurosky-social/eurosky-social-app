import {useLingui} from '@lingui/react/macro'

import {BuildingComplexPlus_Stroke2_Corner0_Rounded as FollowingIcon} from '#/components/icons/Building'
import {MapPinned_Stroke2_Corner0_Rounded as LocalIcon} from '#/components/icons/MapPinned'
import {Trending3_Stroke2_Corner1_Rounded as TopStoriesIcon} from '#/components/icons/Trending'
import {PageTabs} from '#/components/news/Tabs'

export type NewsTab = 'stories' | 'local' | 'following'

/** Each tab's own address, so a tab can be shared or opened on its own. */
export const NEWS_TAB_HREF: Record<NewsTab, string> = {
  stories: '/news/stories',
  local: '/news/local',
  following: '/news/following',
}

/**
 * The News page's tabs: the top stories for everyone, the latest from the
 * reader's places, and the latest from the publications they follow.
 */
export function NewsTabs({active}: {active: NewsTab}) {
  const {t: l} = useLingui()
  return (
    <PageTabs
      testID="newsTabs"
      active={active}
      tabs={[
        {
          id: 'stories',
          to: NEWS_TAB_HREF.stories,
          label: l({message: 'Top stories', context: 'news page tab'}),
          icon: TopStoriesIcon,
          testID: 'newsTab-stories',
        },
        {
          id: 'local',
          to: NEWS_TAB_HREF.local,
          label: l({message: 'Local', context: 'news page tab'}),
          icon: LocalIcon,
          testID: 'newsTab-local',
        },
        {
          id: 'following',
          to: NEWS_TAB_HREF.following,
          label: l({message: 'Following', context: 'news page tab'}),
          icon: FollowingIcon,
          testID: 'newsTab-following',
        },
      ]}
    />
  )
}
