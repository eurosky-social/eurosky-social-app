import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme, web} from '#/alf'
import {BuildingComplexPlus_Stroke2_Corner0_Rounded as FollowingIcon} from '#/components/icons/Building'
import {type Props as IconProps} from '#/components/icons/common'
import {MapPinned_Stroke2_Corner0_Rounded as LocalIcon} from '#/components/icons/MapPinned'
import {Trending3_Stroke2_Corner1_Rounded as TopStoriesIcon} from '#/components/icons/Trending'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'

export type NewsTab = 'stories' | 'local' | 'following'

/** Each tab's own address, so a tab can be shared or opened on its own. */
export const NEWS_TAB_HREF: Record<NewsTab, string> = {
  stories: '/news/stories',
  local: '/news/local',
  following: '/news/following',
}

/**
 * The News page's tabs: the top stories for everyone, the latest from the
 * reader's places, and the latest from the publications they follow. Each
 * is a page of its own, so these are links rather than a pager.
 */
export function NewsTabs({active}: {active: NewsTab}) {
  const {t: l} = useLingui()
  const tabs: {
    id: NewsTab
    label: string
    icon: React.ComponentType<IconProps>
  }[] = [
    {
      id: 'stories',
      label: l({message: 'Top stories', context: 'news page tab'}),
      icon: TopStoriesIcon,
    },
    {
      id: 'local',
      label: l({message: 'Local', context: 'news page tab'}),
      icon: LocalIcon,
    },
    {
      id: 'following',
      label: l({message: 'Following', context: 'news page tab'}),
      icon: FollowingIcon,
    },
  ]
  return (
    <View
      accessibilityRole="tablist"
      testID="newsTabs"
      style={[a.flex_row, a.flex_wrap, a.gap_xl, a.pt_lg]}>
      {tabs.map(tab => (
        <Tab
          key={tab.id}
          to={NEWS_TAB_HREF[tab.id]}
          label={tab.label}
          icon={tab.icon}
          selected={tab.id === active}
          testID={`newsTab-${tab.id}`}
        />
      ))}
    </View>
  )
}

function Tab({
  to,
  label,
  icon: Icon,
  selected,
  testID,
}: {
  to: string
  label: string
  icon: React.ComponentType<IconProps>
  selected: boolean
  testID: string
}) {
  const t = useTheme()
  return (
    <Link
      testID={testID}
      to={to}
      label={label}
      /* The current tab stays where it is rather than stacking itself. */
      action={selected ? 'replace' : 'navigate'}
      accessibilityState={{selected}}
      style={[a.rounded_0, a.px_0, web({cursor: 'pointer'})]}>
      {({hovered, pressed}) => (
        <View
          style={[
            a.flex_row,
            a.align_center,
            a.gap_xs,
            a.pb_xs,
            {
              borderBottomWidth: 3,
              borderBottomColor: selected
                ? t.atoms.text.color
                : hovered || pressed
                  ? t.palette.contrast_200
                  : 'transparent',
            },
          ]}>
          <Icon
            size="md"
            style={
              selected || hovered || pressed
                ? t.atoms.text
                : t.atoms.text_contrast_medium
            }
          />
          <Text
            style={[
              a.text_lg,
              selected ? a.font_bold : a.font_medium,
              selected || hovered || pressed
                ? t.atoms.text
                : t.atoms.text_contrast_medium,
            ]}>
            {label}
          </Text>
        </View>
      )}
    </Link>
  )
}
