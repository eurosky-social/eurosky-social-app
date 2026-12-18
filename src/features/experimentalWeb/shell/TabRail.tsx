import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {type NavigationProp} from '#/lib/routes/types'
import {emitSoftReset} from '#/state/events'
import {useModerationInboxUnreadCountQuery} from '#/state/queries/moderation-inbox'
import {useUnreadNotifications} from '#/state/queries/notifications/unread'
import {PressableWithHover} from '#/view/com/util/PressableWithHover'
import {Logo} from '#/view/icons/Logo'
import {atoms as a, useTheme} from '#/alf'
import {
  Apps_Filled_Corner0_Rounded as MinisFilledIcon,
  Apps_Stroke2_Corner0_Rounded as MinisIcon,
} from '#/components/icons/Apps'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {Group3_Stroke2_Corner0_Rounded as SocialIcon} from '#/components/icons/Group'
import {
  SettingsGear2_Filled_Corner0_Rounded as SettingsFilledIcon,
  SettingsGear2_Stroke2_Corner0_Rounded as SettingsIcon,
} from '#/components/icons/Settings'
import {Text} from '#/components/Typography'
import {TILES_AVAILABLE} from '#/features/tiles/availability'
import {router} from '#/routes'
import {type ShellTab, TAB_RAIL_WIDTH} from './tabs'

/** The rail's own colours: ink in the light theme, a step off the page in the dark ones. */
function useRailColours() {
  const t = useTheme()
  return t.scheme === 'light'
    ? {
        background: '#212121',
        text: '#F7F7F2',
        quiet: '#D9D8D0',
        hover: '#3A3A38',
      }
    : {
        background: t.palette.contrast_25,
        text: t.palette.contrast_975,
        quiet: t.palette.contrast_700,
        hover: t.palette.contrast_100,
      }
}

/**
 * EUROSKY: the rail of tabs at the left edge of a wide window, in the
 * experimental web build (see `./index`). The logo, a tab for each part of
 * the app, and Settings at the foot, which belongs to no one tab.
 */
export function TabRail({
  tab,
  routeName,
}: {
  /** The tab that is open. */
  tab: ShellTab
  routeName: string
}) {
  const {t: l} = useLingui()
  const colours = useRailColours()
  const unreadNotifications = useUnreadNotifications()
  const inbox = useModerationInboxUnreadCountQuery()
  const inboxUnread = (inbox.data?.unreadCounts.total ?? 0) > 0

  return (
    <View
      testID="tabRail"
      role="navigation"
      aria-label={l`Parts of the app`}
      style={[
        a.fixed,
        a.top_0,
        a.h_full,
        a.align_center,
        a.gap_xs,
        a.pt_lg,
        a.pb_md,
        a.z_10,
        {left: 0, width: TAB_RAIL_WIDTH, backgroundColor: colours.background},
      ]}>
      <RailLink
        testID="tabRailLogo"
        href="/"
        label={l`Home`}
        current={routeName === 'Home'}
        hover={colours.hover}
        style={[a.mb_md, {height: 44}]}>
        <Logo width={46} fill={colours.text} />
      </RailLink>
      <RailTab
        testID="tabRailSocial"
        href="/"
        label={l({message: 'Social', context: 'tab: posts and people'})}
        selected={tab === 'social'}
        current={routeName === 'Home'}
        icons={{inactive: SocialIcon, active: SocialIcon}}
        count={tab === 'social' ? undefined : unreadNotifications}
      />
      {TILES_AVAILABLE && (
        <RailTab
          testID="tabRailMinis"
          href="/apps"
          label={l({
            message: 'Minis',
            context: 'link to the screen of installed tiles',
          })}
          selected={tab === 'minis'}
          current={routeName === 'Apps'}
          icons={{inactive: MinisIcon, active: MinisFilledIcon}}
        />
      )}
      <View style={[a.flex_1]} />
      <RailLink
        testID="tabRailSettings"
        href="/settings"
        label={l`Settings`}
        current={routeName === 'Settings'}
        hover={colours.hover}
        style={[{width: 44, height: 44}]}>
        {routeName.startsWith('Settings') ? (
          <SettingsFilledIcon width={24} style={{color: colours.text}} />
        ) : (
          <SettingsIcon width={24} style={{color: colours.quiet}} />
        )}
        {inboxUnread ? (
          <View
            style={[
              a.absolute,
              a.rounded_full,
              {
                top: 8,
                right: 8,
                width: 8,
                height: 8,
                backgroundColor: colours.text,
              },
            ]}
          />
        ) : null}
      </RailLink>
    </View>
  )
}

/** Goes to a page as the side menu's items do, and leaves modified clicks to the browser. */
function useRailPress(href: string, current: boolean) {
  const navigation = useNavigation<NavigationProp>()
  return (e: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault?.()
    if (current) {
      emitSoftReset()
      return
    }
    const [screen, params] = router.matchPath(href)
    // @ts-expect-error matchPath is not typed well enough for navigate, as in the side menu
    navigation.navigate(screen, params, {pop: true})
  }
}

function RailLink({
  testID,
  href,
  label,
  current,
  hover,
  style,
  children,
}: {
  testID: string
  href: string
  label: string
  /** Whether the page it leads to is the one that is open. */
  current: boolean
  hover: string
  style?: React.ComponentProps<typeof View>['style']
  children: React.ReactNode
}) {
  const onPress = useRailPress(href, current)
  return (
    <PressableWithHover
      testID={testID}
      style={[
        a.align_center,
        a.justify_center,
        a.rounded_md,
        a.outline_inset_1,
        a.transition_color,
        style,
      ]}
      hoverStyle={{backgroundColor: hover}}
      // @ts-expect-error the function signature differs on web, as in the side menu
      onPress={onPress}
      href={href}
      dataSet={{noUnderline: 1}}
      role="link"
      accessibilityLabel={label}
      accessibilityHint="">
      {children}
    </PressableWithHover>
  )
}

function RailTab({
  testID,
  href,
  label,
  selected,
  current,
  icons,
  count,
}: {
  testID: string
  href: string
  label: string
  /** Whether this is the tab that is open. */
  selected: boolean
  /** Whether the tab's first page is the page that is open. */
  current: boolean
  icons: {
    inactive: React.ComponentType<SVGIconProps>
    active: React.ComponentType<SVGIconProps>
  }
  /** Something unread in the tab, shown while another tab is open. */
  count?: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const colours = useRailColours()
  const onPress = useRailPress(href, current)
  const Icon = selected ? icons.active : icons.inactive
  const colour = selected ? t.palette.white : colours.quiet
  return (
    <PressableWithHover
      testID={testID}
      style={[
        a.align_center,
        a.justify_center,
        a.rounded_md,
        a.outline_inset_1,
        a.transition_color,
        {width: 54, height: 56, gap: 3},
        selected && {backgroundColor: t.palette.primary_500},
      ]}
      hoverStyle={selected ? undefined : {backgroundColor: colours.hover}}
      // @ts-expect-error the function signature differs on web, as in the side menu
      onPress={onPress}
      href={href}
      dataSet={{noUnderline: 1}}
      role="link"
      aria-current={selected ? 'page' : undefined}
      accessibilityLabel={
        count
          ? l`${label}, ${plural(count, {
              one: '# unread item',
              other: '# unread items',
            })}`
          : label
      }
      accessibilityHint="">
      <Icon aria-hidden={true} width={24} style={{color: colour}} />
      <Text style={[a.text_xs, a.font_semi_bold, {color: colour}]}>
        {label}
      </Text>
      {count ? (
        <Text
          numberOfLines={1}
          style={[
            a.absolute,
            a.text_xs,
            a.font_semi_bold,
            a.rounded_full,
            a.text_center,
            {
              top: 4,
              right: 4,
              minWidth: 16,
              paddingHorizontal: 4,
              paddingVertical: 1,
              lineHeight: a.text_sm.fontSize,
              backgroundColor: t.palette.primary_500,
              color: t.palette.white,
            },
          ]}>
          {count}
        </Text>
      ) : null}
    </PressableWithHover>
  )
}
