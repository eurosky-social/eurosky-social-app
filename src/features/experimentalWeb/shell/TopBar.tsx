import {useLayoutEffect} from 'react'
import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation} from '@react-navigation/native'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {type NavigationProp} from '#/lib/routes/types'
import {emitSoftReset} from '#/state/events'
import {useModerationInboxUnreadCountQuery} from '#/state/queries/moderation-inbox'
import {useUnreadNotifications} from '#/state/queries/notifications/unread'
import {useProfilesQuery} from '#/state/queries/profile'
import {useSession, useSessionApi} from '#/state/session'
import {useSetDrawerOpen} from '#/state/shell'
import {PressableWithHover} from '#/view/com/util/PressableWithHover'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {Logo} from '#/view/icons/Logo'
import {SwitchMenuItems} from '#/view/shell/desktop/LeftNav'
import {DesktopSearch} from '#/view/shell/desktop/Search'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {SearchInput} from '#/components/forms/SearchInput'
import {
  Apps_Filled_Corner0_Rounded as MinisFilledIcon,
  Apps_Stroke2_Corner0_Rounded as MinisIcon,
} from '#/components/icons/Apps'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {Group3_Stroke2_Corner0_Rounded as SocialIcon} from '#/components/icons/Group'
import {MagnifyingGlass_Stroke2_Corner0_Rounded as SearchIcon} from '#/components/icons/MagnifyingGlass'
import {
  SettingsGear2_Filled_Corner0_Rounded as SettingsFilledIcon,
  SettingsGear2_Stroke2_Corner0_Rounded as SettingsIcon,
} from '#/components/icons/Settings'
import * as Menu from '#/components/Menu'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {IS_WEB} from '#/env'
import {useActorStatus} from '#/features/liveNow'
import {TILES_AVAILABLE} from '#/features/tiles/availability'
import {setMinisSearch, useMinisSearch} from '#/features/tiles/search'
import {router} from '#/routes'
import {useShellColours, useTabbedLayout} from './index'
import {SHELL_TOP_VAR, type ShellTab, TOP_BAR_HEIGHT} from './tabs'

/** How big the buttons at the bar's right end are, and the tabs are tall. */
const CONTROL_SIZE = 44

/**
 * EUROSKY: the bar across the top of the window in the experimental web
 * build, signed in (see `./tabs`). It is there at every width, on every
 * page: the logo, the switch between the tabs, a search box that follows
 * the tab, Settings and the account.
 *
 * It is also what says a mini is a mini. A mini fills the page under the
 * bar and can draw anything there, but the bar is the app's own and no mini
 * can reach it.
 */
export function TopBar({
  tab,
  routeName,
}: {
  /** The tab that is open. */
  tab: ShellTab
  routeName: string
}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const colours = useShellColours()
  const layout = useTabbedLayout()
  const {gtMobile} = useBreakpoints()
  const unreadNotifications = useUnreadNotifications()
  const top = layout?.top ?? TOP_BAR_HEIGHT
  /* A box in a window with room for the right column, a button in a narrower one. */
  const searchBox = !!layout?.rightColumnWidth

  /*
   * Whatever sticks to the top of the window stops under the bar, and reads
   * where that is from here (`STICKY_TOP` in `#/components/Layout/const`).
   */
  useLayoutEffect(() => {
    if (!IS_WEB) return
    const root = document.documentElement
    root.style.setProperty(SHELL_TOP_VAR, `${top}px`)
    return () => {
      root.style.removeProperty(SHELL_TOP_VAR)
    }
  }, [top])

  return (
    <View
      testID="topBar"
      role="banner"
      style={[
        a.fixed,
        a.top_0,
        a.left_0,
        a.right_0,
        a.flex_row,
        a.align_center,
        a.border_b,
        a.z_10,
        gtMobile ? [a.gap_md, a.px_lg] : [a.gap_sm, a.px_md],
        {
          height: TOP_BAR_HEIGHT,
          borderBottomColor: colours.line,
          backgroundColor: gtMobile ? colours.page : colours.sheet,
        },
      ]}>
      <BarLink
        testID="topBarLogo"
        href="/"
        label={l`Home`}
        current={routeName === 'Home'}
        style={[a.px_xs, {height: CONTROL_SIZE}]}>
        <Logo width={gtMobile ? 64 : 52} fill={t.atoms.text.color} />
      </BarLink>

      {TILES_AVAILABLE && (
        <View
          role="navigation"
          aria-label={l`Parts of the app`}
          style={[
            a.flex_row,
            a.border,
            {
              padding: 2,
              gap: 2,
              borderRadius: 16,
              borderColor: colours.line,
              backgroundColor: gtMobile ? colours.sheet : colours.page,
            },
          ]}>
          <Tab
            testID="topBarSocial"
            href="/"
            label={l({message: 'Social', context: 'tab: posts and people'})}
            selected={tab === 'social'}
            current={routeName === 'Home'}
            icons={{inactive: SocialIcon, active: SocialIcon}}
            count={tab === 'social' ? undefined : unreadNotifications}
          />
          <Tab
            testID="topBarMinis"
            href="/apps"
            label={l({
              message: 'Minis',
              context: 'link to the screen of installed tiles',
            })}
            selected={tab === 'minis'}
            current={routeName === 'Apps'}
            icons={{inactive: MinisIcon, active: MinisFilledIcon}}
          />
        </View>
      )}

      <View style={[a.flex_1, a.align_center]}>
        {searchBox && (
          <View style={[a.w_full, {maxWidth: 440}]}>
            {tab === 'minis' ? (
              <MinisSearch onMinisPage={routeName === 'Apps'} />
            ) : (
              <DesktopSearch placeholder={l`Search posts and people`} />
            )}
          </View>
        )}
      </View>

      {!searchBox && (
        <BarLink
          testID="topBarSearch"
          href={tab === 'minis' ? '/apps' : '/search'}
          label={tab === 'minis' ? l`Search minis` : l`Search`}
          current={routeName === (tab === 'minis' ? 'Apps' : 'Search')}
          style={[{width: CONTROL_SIZE, height: CONTROL_SIZE}]}>
          <SearchIcon aria-hidden={true} width={22} style={t.atoms.text} />
        </BarLink>
      )}
      {gtMobile && <SettingsLink routeName={routeName} />}
      <Account />
    </View>
  )
}

/** Goes to a page as the side menu's items do, and leaves modified clicks to the browser. */
function useBarPress(href: string, current: boolean) {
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

function BarLink({
  testID,
  href,
  label,
  current,
  style,
  children,
}: {
  testID: string
  href: string
  label: string
  /** Whether the page it leads to is the one that is open. */
  current: boolean
  style?: React.ComponentProps<typeof View>['style']
  children: React.ReactNode
}) {
  const t = useTheme()
  const onPress = useBarPress(href, current)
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
      hoverStyle={t.atoms.bg_contrast_50}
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

function Tab({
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
  const {gtPhone} = useBreakpoints()
  const onPress = useBarPress(href, current)
  const Icon = selected ? icons.active : icons.inactive
  const colour = selected ? t.palette.white : t.atoms.text_contrast_high.color
  return (
    <PressableWithHover
      testID={testID}
      style={[
        a.flex_row,
        a.align_center,
        a.justify_center,
        a.gap_sm,
        a.outline_inset_1,
        a.transition_color,
        gtPhone ? a.px_lg : a.px_md,
        {height: CONTROL_SIZE, borderRadius: 13},
        selected && {backgroundColor: t.palette.primary_500},
      ]}
      hoverStyle={selected ? undefined : t.atoms.bg_contrast_50}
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
      {/* A phone has no room for the pictures beside an unread count. */}
      {gtPhone && (
        <Icon aria-hidden={true} width={18} style={{color: colour}} />
      )}
      <Text style={[a.text_md, a.font_bold, {color: colour}]}>{label}</Text>
      {count ? (
        <Text
          numberOfLines={1}
          style={[
            a.text_xs,
            a.font_bold,
            a.rounded_full,
            a.text_center,
            {
              minWidth: 18,
              paddingHorizontal: 5,
              paddingVertical: 2,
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

/**
 * The search box while the Minis tab is open. What is typed goes to the
 * Minis page, which does the searching (`AppsScreen`); typing while a mini
 * is open goes to that page first.
 */
function MinisSearch({onMinisPage}: {onMinisPage: boolean}) {
  const {t: l} = useLingui()
  const navigation = useNavigation<NavigationProp>()
  const query = useMinisSearch()
  const toMinisPage = () => {
    if (!onMinisPage) navigation.navigate('Apps', undefined, {pop: true})
  }
  return (
    <SearchInput
      testID="topBarMinisSearch"
      label={l`Search minis`}
      placeholder={l`Search minis`}
      value={query}
      onChangeText={text => {
        setMinisSearch(text)
        if (text.trim()) toMinisPage()
      }}
      onClearText={() => setMinisSearch('')}
      onSubmitEditing={toMinisPage}
    />
  )
}

function SettingsLink({routeName}: {routeName: string}) {
  const {t: l} = useLingui()
  const t = useTheme()
  const inbox = useModerationInboxUnreadCountQuery()
  const inboxUnread = (inbox.data?.unreadCounts.total ?? 0) > 0
  const open = routeName.startsWith('Settings')
  const Icon = open ? SettingsFilledIcon : SettingsIcon
  return (
    <BarLink
      testID="topBarSettings"
      href="/settings"
      label={l`Settings`}
      current={routeName === 'Settings'}
      style={[{width: CONTROL_SIZE, height: CONTROL_SIZE}]}>
      <Icon aria-hidden={true} width={22} style={t.atoms.text} />
      {inboxUnread ? (
        <View
          style={[
            a.absolute,
            a.rounded_full,
            {
              top: 9,
              right: 9,
              width: 8,
              height: 8,
              backgroundColor: t.palette.primary_500,
            },
          ]}
        />
      ) : null}
    </BarLink>
  )
}

/**
 * The account at the bar's right end. In a window with a side menu it opens
 * the account's own menu: the other accounts, the profile, signing out, and
 * the links that have no other place in this shell. On a phone it opens the
 * drawer, which holds all of that and the rest of the Social menu.
 */
function Account() {
  const {t: l} = useLingui()
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {currentAccount, accounts, hasSession} = useSession()
  const {logoutEveryAccount} = useSessionApi()
  const setDrawerOpen = useSetDrawerOpen()
  const openLink = useOpenLink()
  const signOutPromptControl = Prompt.usePromptControl()
  const {data} = useProfilesQuery({handles: accounts.map(acc => acc.did)})
  const profiles = data?.profiles
  const profile = profiles?.find(p => p.did === currentAccount?.did)
  const otherAccounts = accounts
    .filter(acc => acc.did !== currentAccount?.did)
    .map(account => ({
      account,
      profile: profiles?.find(p => p.did === account.did),
    }))
  const {isActive: live} = useActorStatus(profile)

  const avatar = (
    <UserAvatar
      avatar={profile?.avatar}
      size={36}
      type={profile?.associated?.labeler ? 'labeler' : 'user'}
      live={live}
      hideLiveBadge
    />
  )
  const buttonStyle = [
    a.align_center,
    a.justify_center,
    a.rounded_full,
    a.outline_inset_1,
    a.transition_color,
    {width: CONTROL_SIZE, height: CONTROL_SIZE},
  ]

  if (!gtMobile) {
    return (
      <PressableWithHover
        testID="topBarAccount"
        style={buttonStyle}
        hoverStyle={t.atoms.bg_contrast_50}
        onPress={() => setDrawerOpen(true)}
        role="button"
        accessibilityLabel={l`Open the menu`}
        accessibilityHint="">
        {avatar}
      </PressableWithHover>
    )
  }

  return (
    <>
      <Menu.Root>
        <Menu.Trigger label={l`Account and more`}>
          {({props, state, control}) => (
            <PressableWithHover
              {...props}
              testID="topBarAccount"
              style={[
                buttonStyle,
                (state.focused || control.isOpen) && t.atoms.bg_contrast_50,
                web({cursor: 'pointer'}),
              ]}
              hoverStyle={t.atoms.bg_contrast_50}
              accessibilityHint="">
              {avatar}
            </PressableWithHover>
          )}
        </Menu.Trigger>
        <SwitchMenuItems
          accounts={otherAccounts}
          signOutPromptControl={signOutPromptControl}>
          <Menu.Divider />
          <Menu.Group>
            <Menu.Item
              label={l`Donate`}
              onPress={() => void openLink(BRAND.links.donate)}>
              <Menu.ItemText>
                <Trans>Donate</Trans>
              </Menu.ItemText>
            </Menu.Item>
            {hasSession && (
              <Menu.Item
                label={l`Send feedback`}
                onPress={() => void openLink(BRAND.links.feedback)}>
                <Menu.ItemText>
                  <Trans>Feedback</Trans>
                </Menu.ItemText>
              </Menu.Item>
            )}
            <Menu.Item
              label={l`Privacy`}
              onPress={() => void openLink(BRAND.links.privacy)}>
              <Menu.ItemText>
                <Trans>Privacy</Trans>
              </Menu.ItemText>
            </Menu.Item>
            <Menu.Item
              label={l`Terms`}
              onPress={() => void openLink(BRAND.links.tos)}>
              <Menu.ItemText>
                <Trans>Terms</Trans>
              </Menu.ItemText>
            </Menu.Item>
          </Menu.Group>
        </SwitchMenuItems>
      </Menu.Root>
      <Prompt.Basic
        control={signOutPromptControl}
        title={l`Sign out?`}
        description={l`You will be signed out of all your accounts.`}
        onConfirm={() => logoutEveryAccount('Settings')}
        confirmButtonCta={l`Sign out`}
        cancelButtonCta={l`Cancel`}
        confirmButtonColor="negative"
      />
    </>
  )
}
