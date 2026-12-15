import {Fragment, useCallback, useMemo, useState} from 'react'
import {
  type GestureResponderEvent,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'
import {PlatformInfo} from '@bsky.app/expo-bluesky-swiss-army'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'
import {useNavigation, useNavigationState} from '@react-navigation/native'

import {UNREAD_NOTIFICATION_CAP} from '#/lib/constants'
import {useAccountSwitcher} from '#/lib/hooks/useAccountSwitcher'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {
  getCurrentRoute,
  getTabState,
  isCurrentProfileRoute,
  isTab,
  TabState,
} from '#/lib/routes/helpers'
import {makeProfileLink} from '#/lib/routes/links'
import {type SidebarTab} from '#/lib/routes/tab-to-nav-item'
import {
  type CommonNavigatorParams,
  type NavigationProp,
} from '#/lib/routes/types'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {isInvalidHandle, sanitizeHandle} from '#/lib/strings/handles'
import {emitSoftReset} from '#/state/events'
import {useHomeBadge} from '#/state/home-badge'
import {useFetchHandle} from '#/state/queries/handle'
import {useUnreadMessageCount} from '#/state/queries/messages/list-conversations'
import {useModerationInboxUnreadCountQuery} from '#/state/queries/moderation-inbox'
import {useUnreadNotifications} from '#/state/queries/notifications/unread'
import {useProfileQuery, useProfilesQuery} from '#/state/queries/profile'
import {type SessionAccount, useSession, useSessionApi} from '#/state/session'
import {useLoggedOutViewControls} from '#/state/shell/logged-out'
import {useCloseAllActiveElements} from '#/state/util'
import {LoadingPlaceholder} from '#/view/com/util/LoadingPlaceholder'
import {PressableWithHover} from '#/view/com/util/PressableWithHover'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {NavSignupCard} from '#/view/shell/NavSignupCard'
import {ShortsTheme} from '#/screens/Shorts/Theme'
import {
  atoms as a,
  native,
  tokens,
  useBreakpoints,
  useLayoutBreakpoints,
  useTheme,
  web,
} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {type DialogControlProps} from '#/components/Dialog'
import {ArrowBoxLeft_Stroke2_Corner0_Rounded as LeaveIcon} from '#/components/icons/Arrow'
import {BrandLogo} from '#/components/icons/BrandLogo'
import {type Props as SVGIconProps} from '#/components/icons/common'
import {DotGrid3x1_Stroke2_Corner0_Rounded as EllipsisIcon} from '#/components/icons/DotGrid'
import {EditBig_Stroke2_Corner2_Rounded as EditBigIcon} from '#/components/icons/EditBig'
import {PlusLarge_Stroke2_Corner0_Rounded as PlusIcon} from '#/components/icons/Plus'
import {UserCircle_Stroke2_Corner0_Rounded as UserCircleIcon} from '#/components/icons/UserCircle'
import {
  PINNED_LEFT_NAV_RAIL_WIDTH,
  PINNED_LEFT_NAV_WIDTH,
} from '#/components/Layout/const'
import {
  CENTER_COLUMN_OFFSET,
  CENTER_COLUMN_WIDTH,
} from '#/components/Layout/const'
import * as Menu from '#/components/Menu'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {useAgeAssurance} from '#/ageAssurance'
import {useAnalytics} from '#/analytics'
import {type Events} from '#/analytics/metrics/types'
import {PRODUCT} from '#/config/product'
import {IS_IOS, IS_NATIVE, IS_WEB} from '#/env'
import {isFollowingV2HomeDotEnabled} from '#/features/followingV2/eligibility'
import {useActorStatus} from '#/features/liveNow'
import {StartOnboardingLink} from '#/features/newsPreferences/components/StartOnboardingLink'
/* DEV ONLY: test personas, renders nothing in production. */
import {DevPersonaMenuItems} from '#/features/newsPreferences/devPersonas'
import {
  groupStartingAt,
  isNavigationActive,
  isSecondaryDestination,
} from '#/features/product/navigation/model'
import {NavGroupHeading} from '#/features/product/navigation/NavGroupHeading'
import {useProductNavigation} from '#/features/product/navigation/useProductNavigation'
import {type app} from '#/lexicons'
import {router} from '#/routes'
import {getComposeButtonLayout} from './composeButtonLayout'

const LARGE_ELEMENT_SIZE = 48
const NAV_ICON_WIDTH = 28
const SECONDARY_NAV_ICON_WIDTH = 20

export const LEFT_NAV_STANDARD_WIDTH = 240
export const LEFT_NAV_MINIMAL_WIDTH = 80
const LEFT_NAV_PWI_WIDTH = 245

function ProfileCard({minimal}: {minimal: boolean}) {
  const {currentAccount, accounts} = useSession()
  const {logoutEveryAccount} = useSessionApi()
  const {isLoading, data} = useProfilesQuery({
    handles: accounts.map(acc => acc.did),
  })
  const profiles = data?.profiles
  const signOutPromptControl = Prompt.usePromptControl()
  const {t: l} = useLingui()
  const t = useTheme()

  const profile = profiles?.find(p => p.did === currentAccount!.did)
  const otherAccounts = accounts
    .filter(acc => acc.did !== currentAccount!.did)
    .map(account => ({
      account,
      profile: profiles?.find(p => p.did === account.did),
    }))

  const {isActive: live} = useActorStatus(profile)

  return (
    <View
      testID="desktop-account-control"
      style={[a.pb_md, !minimal && [a.w_full, a.align_start]]}>
      {!isLoading && profile ? (
        <Menu.Root>
          <Menu.Trigger label={l`Switch accounts`}>
            {({props, state, control}) => {
              const active = state.hovered || state.focused || control.isOpen
              return (
                <Button
                  label={props.accessibilityLabel}
                  {...props}
                  style={[
                    a.w_full,
                    a.transition_color,
                    active ? t.atoms.bg_contrast_25 : a.transition_delay_50ms,
                    a.rounded_full,
                    a.justify_between,
                    a.align_center,
                    a.flex_row,
                    {gap: 6},
                    !minimal && [a.pl_lg, a.pr_md],
                  ]}>
                  <View
                    style={[
                      !PlatformInfo.getIsReducedMotionEnabled() && [
                        a.transition_transform,
                        {transitionDuration: '250ms'},
                        !active && a.transition_delay_50ms,
                      ],
                      a.relative,
                      a.z_10,
                      active && {
                        transform: [
                          {scale: !minimal ? 2 / 3 : 0.8},
                          {translateX: !minimal ? -22 : 0},
                        ],
                      },
                    ]}>
                    <UserAvatar
                      avatar={profile.avatar}
                      size={LARGE_ELEMENT_SIZE}
                      type={profile?.associated?.labeler ? 'labeler' : 'user'}
                      live={live}
                    />
                  </View>
                  {!minimal && (
                    <>
                      <View
                        style={[
                          a.flex_1,
                          a.transition_opacity,
                          !active && a.transition_delay_50ms,
                          {
                            marginLeft: tokens.space.xl * -1,
                            opacity: active ? 1 : 0,
                          },
                        ]}>
                        <Text
                          emoji
                          style={[a.font_bold, a.text_sm, a.leading_snug]}
                          numberOfLines={1}>
                          {sanitizeDisplayName(
                            profile.displayName || profile.handle,
                          )}
                        </Text>
                        <Text
                          style={[
                            a.text_xs,
                            a.leading_snug,
                            t.atoms.text_contrast_medium,
                          ]}
                          numberOfLines={1}>
                          {sanitizeHandle(profile.handle, '@')}
                        </Text>
                      </View>
                      <EllipsisIcon
                        aria-hidden={true}
                        style={[
                          t.atoms.text_contrast_medium,
                          a.transition_opacity,
                          {opacity: active ? 1 : 0},
                        ]}
                        size="sm"
                      />
                    </>
                  )}
                </Button>
              )
            }}
          </Menu.Trigger>
          <SwitchMenuItems
            accounts={otherAccounts}
            signOutPromptControl={signOutPromptControl}
          />
        </Menu.Root>
      ) : (
        <LoadingPlaceholder
          width={LARGE_ELEMENT_SIZE}
          height={LARGE_ELEMENT_SIZE}
          style={[a.rounded_full, !minimal && a.ml_lg]}
        />
      )}
      <Prompt.Basic
        control={signOutPromptControl}
        title={l`Sign out?`}
        description={l`You will be signed out of all your accounts.`}
        onConfirm={() => logoutEveryAccount('Settings')}
        confirmButtonCta={l`Sign out`}
        cancelButtonCta={l`Cancel`}
        confirmButtonColor="negative"
      />
    </View>
  )
}

function SwitchMenuItems({
  accounts,
  signOutPromptControl,
}: {
  accounts:
    | {
        account: SessionAccount
        profile?: app.bsky.actor.defs.ProfileViewDetailed
      }[]
    | undefined
  signOutPromptControl: DialogControlProps
}) {
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const {onPressSwitchAccount, pendingDid} = useAccountSwitcher()
  const navigation = useNavigation<NavigationProp>()
  const {control} = Menu.useMenuContext()
  const currentRouteInfo = useNavigationState(state => {
    if (!state) {
      return {name: 'Home'}
    }
    return getCurrentRoute(state)
  })
  const profileLink = currentAccount ? makeProfileLink(currentAccount) : '/'
  const isCurrent = isCurrentProfileRoute({
    routeName: currentRouteInfo.name,
    profileName:
      currentRouteInfo.name === 'Profile'
        ? (currentRouteInfo.params as CommonNavigatorParams['Profile']).name
        : undefined,
    currentHandle: currentAccount?.handle,
  })
  const {setShowLoggedOut} = useLoggedOutViewControls()
  const closeEverything = useCloseAllActiveElements()

  const onAddAnotherAccount = () => {
    setShowLoggedOut(true)
    closeEverything()
  }

  const onProfilePress = (e: GestureResponderEvent) => {
    if (IS_WEB) {
      const mouseEvent = e as unknown as React.MouseEvent<
        HTMLAnchorElement,
        MouseEvent
      >
      if (mouseEvent.ctrlKey || mouseEvent.metaKey || mouseEvent.altKey) {
        return
      }
      mouseEvent.preventDefault()
    }

    const onNavigate = () => {
      if (isCurrent) {
        emitSoftReset()
      } else {
        const [screen, params] = router.matchPath(profileLink)
        // @ts-expect-error TODO: type matchPath well enough that it can be plugged into navigation.navigate directly
        navigation.navigate(screen, params, {pop: true})
      }
    }

    if (IS_IOS) {
      onNavigate()
    } else if (IS_NATIVE) {
      control.close()
      onNavigate()
    } else {
      control.close(onNavigate)
    }
  }

  return (
    <Menu.Outer>
      {accounts && accounts.length > 0 && (
        <>
          <Menu.LabelText>
            <Trans>Switch account</Trans>
          </Menu.LabelText>
          <Menu.Group>
            {/* Native groups require Menu.Item as a direct child. */}
            {accounts.map(({account, profile}) => (
              <Menu.Item
                key={account.did}
                disabled={!!pendingDid}
                style={[a.gap_sm, {minWidth: 150}]}
                label={l`Switch to ${sanitizeHandle(
                  profile?.handle ?? account.handle,
                  '@',
                )}`}
                onPress={() =>
                  void onPressSwitchAccount(account, 'SwitchAccount')
                }>
                <SwitchMenuItemAvatar profile={profile} />
                <Menu.ItemText>
                  {sanitizeHandle(profile?.handle ?? account.handle, '@')}
                </Menu.ItemText>
              </Menu.Item>
            ))}
          </Menu.Group>
          <Menu.Divider />
        </>
      )}
      <Menu.Group>
        <Menu.Item
          label={l`Go to profile`}
          onPress={onProfilePress}
          // @ts-expect-error href is web-only -prf
          href={profileLink}>
          <Menu.ItemIcon icon={UserCircleIcon} />
          <Menu.ItemText>
            <Trans>Go to profile</Trans>
          </Menu.ItemText>
        </Menu.Item>
        <Menu.Item label={l`Add another account`} onPress={onAddAnotherAccount}>
          <Menu.ItemIcon icon={PlusIcon} />
          <Menu.ItemText>
            <Trans>Add another account</Trans>
          </Menu.ItemText>
        </Menu.Item>
        <Menu.Item label={l`Sign out`} onPress={signOutPromptControl.open}>
          <Menu.ItemIcon icon={LeaveIcon} />
          <Menu.ItemText>
            <Trans>Sign out</Trans>
          </Menu.ItemText>
        </Menu.Item>
      </Menu.Group>
      <DevPersonaMenuItems />
    </Menu.Outer>
  )
}

function SwitchMenuItemAvatar({
  profile,
}: {
  profile: app.bsky.actor.defs.ProfileViewDetailed | undefined
}) {
  const {isActive: live} = useActorStatus(profile)

  return (
    <View>
      <UserAvatar
        avatar={profile?.avatar}
        size={20}
        type={profile?.associated?.labeler ? 'labeler' : 'user'}
        live={live}
        hideLiveBadge
      />
    </View>
  )
}

interface NavItemProps {
  count?: string
  hasNew?: boolean
  href: string
  icons: {
    inactive: React.ComponentType<SVGIconProps>
    active: React.ComponentType<SVGIconProps>
  }
  label: string
  minimal: boolean
  navItem: Events['nav:click']['item']
  /** Other routes that belong to this item's section, for its active state. */
  relatedRoutes?: readonly string[]
  tab?: SidebarTab
  selected?: boolean
  onNavigateTab?: (tab: SidebarTab) => void
  /** A smaller item, for links below the main destinations. */
  secondary?: boolean
  /** Shows the reader's avatar in place of the icon. */
  avatar?: boolean
}

function NavItem({
  count,
  hasNew,
  href,
  icons,
  label,
  minimal,
  navItem,
  relatedRoutes,
  tab,
  selected,
  onNavigateTab,
  secondary = false,
  avatar = false,
}: NavItemProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const ax = useAnalytics()
  const {currentAccount} = useSession()

  const [pathName] = useMemo(() => router.matchPath(href), [href])
  const navigationState = useNavigationState(state => state)
  const currentRouteInfo = getCurrentRoute(navigationState)
  const isCurrent =
    navItem === 'profile'
      ? isCurrentProfileRoute({
          routeName: currentRouteInfo.name,
          profileName:
            currentRouteInfo.name === 'Profile'
              ? (currentRouteInfo.params as CommonNavigatorParams['Profile'])
                  .name
              : undefined,
          currentHandle: currentAccount?.handle,
        })
      : isTab(currentRouteInfo.name, pathName)
  const isSelected =
    selected ??
    (IS_NATIVE && tab
      ? getTabState(navigationState, tab) !== TabState.Outside
      : isCurrent)
  const isRelated =
    currentRouteInfo.name.startsWith(pathName) ||
    !!relatedRoutes?.includes(currentRouteInfo.name)
  const navigation = useNavigation<NavigationProp>()
  const onPressWrapped = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement, MouseEvent>) => {
      ax.metric('nav:click', {item: navItem, surface: 'leftNav'})
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return
      }
      e.preventDefault?.()
      if (tab && onNavigateTab) {
        onNavigateTab(tab)
        return
      }
      if (isCurrent) {
        emitSoftReset()
      } else {
        const [screen, params] = router.matchPath(href)
        // @ts-expect-error TODO: type matchPath well enough that it can be plugged into navigation.navigate directly
        navigation.navigate(screen, params, {pop: true})
      }
    },
    [navigation, href, isCurrent, ax, navItem, onNavigateTab, tab],
  )

  const Icon =
    isSelected || (!IS_NATIVE && isRelated) ? icons.active : icons.inactive

  return (
    <PressableWithHover
      style={[
        a.flex_row,
        a.align_center,
        secondary ? [a.px_md, a.py_sm] : a.p_md,
        a.rounded_full,
        a.gap_sm,
        a.outline_inset_1,
        a.transition_color,
      ]}
      hoverStyle={t.atoms.bg_contrast_25}
      // @ts-expect-error the function signature differs on web -prf
      onPress={onPressWrapped}
      href={href}
      dataSet={{noUnderline: 1}}
      role="link"
      accessibilityLabel={label}
      accessibilityState={IS_NATIVE ? {selected: isSelected} : undefined}
      accessibilityHint="">
      <View
        style={[
          a.align_center,
          a.justify_center,
          {
            width: 24,
            height: 24,
          },
          a.z_10,
        ]}>
        {avatar && currentAccount ? (
          <NavItemAvatar did={currentAccount.did} />
        ) : (
          <Icon
            aria-hidden={true}
            width={secondary ? SECONDARY_NAV_ICON_WIDTH : NAV_ICON_WIDTH}
            style={t.atoms.text}
          />
        )}
        {typeof count === 'string' && count ? (
          <View
            style={[
              a.absolute,
              a.inset_0,
              {right: -20}, // more breathing room
            ]}>
            <Text
              accessibilityLabel={l`${plural(count, {
                one: '# unread item',
                other: '# unread items',
              })}`}
              accessibilityHint=""
              accessible={true}
              numberOfLines={1}
              style={[
                a.absolute,
                a.text_xs,
                a.font_semi_bold,
                a.rounded_full,
                a.text_center,
                a.leading_tight,
                a.z_20,
                {
                  top: '-10%',
                  left: count.length === 1 ? 12 : 8,
                  backgroundColor: t.palette.primary_500,
                  color: t.palette.white,
                  lineHeight: a.text_sm.fontSize,
                  paddingHorizontal: 4,
                  paddingVertical: 1,
                  minWidth: 16,
                },
              ]}>
              {count}
            </Text>
          </View>
        ) : hasNew ? (
          <View
            style={[
              a.absolute,
              a.rounded_full,
              a.z_20,
              {
                backgroundColor: t.palette.primary_500,
                width: 8,
                height: 8,
                right: -2,
                top: -4,
              },
            ]}
          />
        ) : null}
      </View>
      {!minimal && (
        <Text
          style={[
            secondary ? a.text_md : a.text_xl,
            isSelected ? a.font_bold : a.font_normal,
          ]}>
          {label}
        </Text>
      )}
    </PressableWithHover>
  )
}

/** The reader's avatar, standing in for the You item's icon. */
function NavItemAvatar({did}: {did: string}) {
  const {data: profile} = useProfileQuery({did})
  return (
    <UserAvatar
      avatar={profile?.avatar}
      size={NAV_ICON_WIDTH - 4}
      type={profile?.associated?.labeler ? 'labeler' : 'user'}
      hideLiveBadge
    />
  )
}

function ComposeBtn({minimal}: {minimal: boolean}) {
  const {currentAccount} = useSession()
  const {getState} = useNavigation()
  const {openComposer} = useOpenComposer()
  const {t: l} = useLingui()
  const [isFetchingHandle, setIsFetchingHandle] = useState(false)
  const fetchHandle = useFetchHandle()

  const getProfileHandle = async () => {
    const routes = getState()?.routes
    const currentRoute = routes?.[routes?.length - 1]

    if (currentRoute?.name === 'Profile') {
      let handle: string | undefined = (
        currentRoute.params as CommonNavigatorParams['Profile']
      ).name

      if (handle.startsWith('did:')) {
        try {
          setIsFetchingHandle(true)
          handle = await fetchHandle(handle)
        } catch (e) {
          handle = undefined
        }
        setIsFetchingHandle(false)
      }

      if (
        !handle ||
        handle === currentAccount?.handle ||
        isInvalidHandle(handle)
      )
        return undefined

      return handle
    }

    return undefined
  }

  const onPressCompose = async () =>
    openComposer({mention: await getProfileHandle(), logContext: 'Fab'})

  const layout = getComposeButtonLayout({minimal, isNative: IS_NATIVE})

  return (
    <View style={layout.container}>
      <Button
        disabled={isFetchingHandle}
        label={l`Compose new post`}
        onPress={() => void onPressCompose()}
        size="large"
        color="primary"
        style={layout.button}>
        <ButtonIcon icon={EditBigIcon} size={minimal ? 'lg' : 'sm'} />
        {!minimal && (
          <ButtonText>
            <Trans context="action">New post</Trans>
          </ButtonText>
        )}
      </Button>
    </View>
  )
}

type DesktopLeftNavProps = {
  routeName: string
  onNavigateTab?: (tab: SidebarTab) => void
}

export function DesktopLeftNav(props: DesktopLeftNavProps) {
  return IS_WEB && props.routeName === 'Shorts' ? (
    <ShortsTheme>
      <DesktopLeftNavContent {...props} />
    </ShortsTheme>
  ) : (
    <DesktopLeftNavContent {...props} />
  )
}

function DesktopLeftNavContent({
  routeName,
  onNavigateTab,
}: DesktopLeftNavProps) {
  const {hasSession, currentAccount} = useSession()
  const navigationState = useNavigationState(state => state)
  const destinations = useProductNavigation('sidebar')
  const {i18n, t: l} = useLingui()
  const ax = useAnalytics()
  const {gtMobile} = useBreakpoints()
  const navigation = useNavigation<NavigationProp>()
  const t = useTheme()

  const aa = useAgeAssurance()
  // splitview uses the minimal variant of the leftnav. unfortunately there's no easy
  // way to thread this data through because of the view hierarchy, so just check the route name
  const isMessagesRelatedScreen =
    !IS_NATIVE &&
    routeName.startsWith('Messages') &&
    aa.state.access === aa.Access.Full
  const {leftNavMinimal: leftNavMinimalBreakpoint, centerColumnOffset} =
    useLayoutBreakpoints()
  const numUnreadNotifications = useUnreadNotifications()
  const numUnreadMessages = useUnreadMessageCount()
  const isModerationInboxEnabled = ax.features.enabled(
    ax.features.ModerationInboxEnable,
  )
  const moderationInboxUnreadCountQuery = useModerationInboxUnreadCountQuery(
    isModerationInboxEnabled,
  )
  const moderationInboxUnreadCount = isModerationInboxEnabled
    ? (moderationInboxUnreadCountQuery.data?.unreadCounts.total ?? 0)
    : 0
  const numUnreadModerationInbox =
    moderationInboxUnreadCount > 0
      ? moderationInboxUnreadCount >= UNREAD_NOTIFICATION_CAP
        ? l({
            message: `${i18n.number(UNREAD_NOTIFICATION_CAP - 1)}+`,
            comment:
              'Displayed when the number of notifications exceeds the cap – for example, 99+',
          })
        : i18n.number(moderationInboxUnreadCount)
      : undefined
  const hasHomeBadge = useHomeBadge()
  const insets = useSafeAreaInsets()

  const leftNavMinimal = isMessagesRelatedScreen || leftNavMinimalBreakpoint
  const profileAtBottom = PRODUCT.id === 'news'
  /* Pinned to the window edge, so content can use the rest of the width. */
  const pinned = !IS_NATIVE && PRODUCT.layout.leftNav === 'pinned'

  if (!hasSession && (!gtMobile || (pinned && leftNavMinimal))) {
    return null
  }

  const content = (
    <>
      {hasSession && profileAtBottom && (
        <View style={[leftNavMinimal ? a.py_lg : a.p_lg, a.pb_xl]}>
          <PressableWithHover
            testID="sidebar-brand-link"
            // @ts-expect-error the function signature differs on web
            onPress={(event: React.MouseEvent<HTMLAnchorElement>) => {
              if (event?.ctrlKey || event?.metaKey || event?.altKey) return
              event?.preventDefault?.()
              const [screen, params] = router.matchPath('/')
              // @ts-expect-error matchPath is not typed tightly enough for navigate
              navigation.navigate(screen, params, {pop: true})
            }}
            href="/"
            dataSet={{noUnderline: 1}}
            role="link"
            accessibilityLabel={l({
              message: 'Today',
              context: 'news app navigation',
            })}
            accessibilityHint=""
            hoverStyle={{opacity: 0.8}}
            style={[a.self_start]}>
            <BrandLogo
              variant={leftNavMinimal ? 'mark' : 'wordmark'}
              size={leftNavMinimal ? 28 : 136}
              fill={t.atoms.text.color}
              accessibilityLabel="mu news"
              accessibilityHint=""
            />
          </PressableWithHover>
        </View>
      )}
      {hasSession ? (
        !profileAtBottom && <ProfileCard minimal={leftNavMinimal} />
      ) : !leftNavMinimal ? (
        <View style={[a.pt_xl]}>
          <NavSignupCard />
        </View>
      ) : null}
      {destinations.map((destination, index) => (
        <Fragment key={destination.id}>
          {groupStartingAt(destinations, index, PRODUCT.navigation) && (
            <NavGroupHeading
              group={groupStartingAt(destinations, index, PRODUCT.navigation)!}
              first={index === 0}
              minimal={leftNavMinimal}
            />
          )}
          <NavItem
            label={i18n._(destination.label)}
            href={destination.href}
            navItem={destination.metricItem}
            tab={destination.tab}
            selected={isNavigationActive(destination, navigationState, {
              native: IS_NATIVE,
              handle: currentAccount?.handle,
              destinations,
            })}
            relatedRoutes={destination.routes}
            onNavigateTab={onNavigateTab}
            minimal={leftNavMinimal}
            icons={destination.icons}
            secondary={isSecondaryDestination(destination, PRODUCT.navigation)}
            avatar={PRODUCT.id === 'news' && destination.id === 'profile'}
            count={
              destination.id === 'notifications'
                ? numUnreadNotifications
                : destination.id === 'chat'
                  ? aa.flags.chatDisabled
                    ? undefined
                    : numUnreadMessages.numUnread
                  : destination.id === 'settings'
                    ? numUnreadModerationInbox
                    : undefined
            }
            hasNew={
              destination.id === 'home'
                ? hasHomeBadge && isFollowingV2HomeDotEnabled(ax)
                : destination.id === 'chat' &&
                  !aa.flags.chatDisabled &&
                  numUnreadMessages.hasNew
            }
          />
        </Fragment>
      ))}
      {/* TEMPORARY(onboarding, EUR-778): remove before release. */}
      {hasSession && PRODUCT.id === 'news' && (
        <StartOnboardingLink minimal={leftNavMinimal} />
      )}
      {hasSession && PRODUCT.capabilities.standalonePosting && (
        <ComposeBtn minimal={leftNavMinimal} />
      )}
      {hasSession && profileAtBottom && (
        <View style={[a.pt_lg, {marginTop: 'auto'}]}>
          <ProfileCard minimal={leftNavMinimal} />
        </View>
      )}
    </>
  )

  return (
    <View
      role="navigation"
      pointerEvents={IS_NATIVE ? 'box-none' : undefined}
      style={[
        a.fixed,
        a.top_0,
        profileAtBottom && a.bottom_0,
        web(a.p_lg),
        pinned
          ? [
              a.bottom_0,
              {
                top: 0,
                left: 0,
                width: leftNavMinimal
                  ? PINNED_LEFT_NAV_RAIL_WIDTH
                  : PINNED_LEFT_NAV_WIDTH,
              },
              leftNavMinimal && [a.align_center, web(a.overflow_x_hidden)],
              web({
                maxHeight: '100vh',
                overflowY: 'auto',
                scrollbarWidth: 'thin',
              }),
            ]
          : [
              styles.leftNav,
              native(a.bottom_0),
              !hasSession && !leftNavMinimal && {width: LEFT_NAV_PWI_WIDTH},
              leftNavMinimal && [
                {width: LEFT_NAV_MINIMAL_WIDTH},
                !IS_NATIVE && a.h_full,
                a.align_center,
                web(a.overflow_x_hidden),
              ],
              web({
                maxHeight: '100vh',
                overflowY: 'auto',
                scrollbarWidth: 'thin',
              }),
              {
                transform: [
                  {
                    translateX:
                      -(CENTER_COLUMN_WIDTH / 2) +
                      (centerColumnOffset ? CENTER_COLUMN_OFFSET : 0) +
                      (!IS_NATIVE &&
                      isMessagesRelatedScreen &&
                      !leftNavMinimalBreakpoint
                        ? LEFT_NAV_MINIMAL_WIDTH - LEFT_NAV_STANDARD_WIDTH
                        : 0),
                  },
                  {translateX: '-100%'},
                  ...a.scrollbar_offset.transform,
                ],
              },
            ],
      ]}>
      {IS_NATIVE ? (
        <ScrollView
          style={[a.flex_1, a.w_full]}
          contentContainerStyle={[
            a.p_lg,
            profileAtBottom && a.flex_grow,
            {
              paddingTop: insets.top + tokens.space.lg,
              paddingBottom: insets.bottom + tokens.space.lg,
            },
          ]}
          showsVerticalScrollIndicator={false}>
          {content}
        </ScrollView>
      ) : (
        content
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  leftNav: {
    left: '50%',
    width: LEFT_NAV_STANDARD_WIDTH,
  },
})
