import {memo, useContext, useMemo} from 'react'
import {
  type StyleProp,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import Animated, {
  type AnimatedRef,
  type AnimatedScrollViewProps,
  useAnimatedStyle,
} from 'react-native-reanimated'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

import {useEnableMinimalShellModeForScreen} from '#/state/shell'
import {useShellLayout} from '#/state/shell/shell-layout'
import {useIsWithinSplitView} from '#/screens/Messages/components/splitView/context'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {shouldCenterNativeTabletContent} from '#/alf/breakpoints.shared'
import {useDialogContext} from '#/components/Dialog'
import {
  CENTER_COLUMN_WIDTH,
  SCROLLBAR_OFFSET,
  VIEWPORT_HEIGHT,
} from '#/components/Layout/const'
import {ScrollbarOffsetContext} from '#/components/Layout/context'
import {useCenterColumnOffset} from '#/components/Layout/offset'
import {IS_IPAD, IS_WEB} from '#/env'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {useTabbedLayout} from '#/features/experimentalWeb/shell'
import {Sheet, SheetCover} from '#/features/experimentalWeb/shell/Sheet'

export * from '#/components/Layout/const'
export * as Header from '#/components/Layout/Header'
export {useCenterColumnOffset} from '#/components/Layout/offset'

export type ScreenProps = React.ComponentProps<typeof View> & {
  style?: StyleProp<ViewStyle>
  noInsetTop?: boolean
  minimalShell?: boolean
  /**
   * Skips the fixed center-column edges, for a screen that lays its content out
   * at another width and draws its own frame (e.g. the news explore
   * spread, which reaches into the right column).
   */
  noCenterBorders?: boolean
  /** Skip the centered desktop-width borders for immersive content. */
  fullBleed?: boolean
}

/**
 * Outermost component of every screen
 */
export const Screen = memo(function Screen({
  style,
  noInsetTop,
  minimalShell = false,
  noCenterBorders = false,
  fullBleed = false,
  ...props
}: ScreenProps) {
  const {top} = useSafeAreaInsets()
  const {isWithinSplitView} = useIsWithinSplitView()
  const {gtMobile} = useBreakpoints()

  useEnableMinimalShellModeForScreen({enabled: minimalShell})

  return (
    <>
      {!fullBleed && !noCenterBorders && !isWithinSplitView ? (
        IS_WEB ? (
          <WebCenterBorders />
        ) : gtMobile ? (
          <NativeCenterBorders />
        ) : null
      ) : null}
      <View
        style={[
          a.util_screen_outer,
          // EUROSKY: a screen fills the window under the top bar, where there is one.
          EXPERIMENTAL_WEB_ENABLED && web({minHeight: VIEWPORT_HEIGHT}),
          {paddingTop: noInsetTop ? 0 : top},
          isWithinSplitView && {maxHeight: '100%'},
          style,
        ]}
        {...props}
      />
      {IS_WEB && !fullBleed && !noCenterBorders && !isWithinSplitView ? (
        <WebCenterCover />
      ) : null}
    </>
  )
})

export type ContentProps = AnimatedScrollViewProps & {
  style?: StyleProp<ViewStyle>
  contentContainerStyle?: StyleProp<ViewStyle>
  ignoreTabletLayoutOffset?: boolean
  ref?: AnimatedRef<Animated.ScrollView>
}

/**
 * Default scroll view for simple pages
 */
export const Content = memo(function Content({
  children,
  style,
  contentContainerStyle,
  centerContent,
  ignoreTabletLayoutOffset,
  automaticallyAdjustsScrollIndicatorInsets,
  ref,
  ...props
}: ContentProps) {
  const t = useTheme()
  const {footerHeight} = useShellLayout()
  const {isWithinSplitView} = useIsWithinSplitView()
  const {gtMobile} = useBreakpoints()
  const {isWithinDialog} = useDialogContext()
  const {isWithinOffsetView} = useContext(ScrollbarOffsetContext)
  const centerOnTablet = shouldCenterNativeTabletContent({
    gtMobile,
    isWithinDialog,
    isWithinSplitView,
    isWithinOffsetView,
  })
  const isWithinContainedTabletSurface =
    isWithinDialog || isWithinSplitView || isWithinOffsetView
  const usesSystemScrollIndicatorInsets =
    gtMobile && !isWithinContainedTabletSurface
  const offsetContext = useMemo(() => ({isWithinOffsetView: true}), [])

  // note - if we ever make the footer transparent in any way,
  // we'll need to change this to use contentInsets/scrollIndicatorInsets
  // on iOS and contentContainerStyle padding on Android -sfn
  const animatedStyle = useAnimatedStyle(() => {
    return {
      marginBottom: footerHeight.get(),
    }
  })

  const scrollView = (
    <Animated.ScrollView
      ref={ref}
      id="content"
      centerContent={centerOnTablet ? false : centerContent}
      automaticallyAdjustsScrollIndicatorInsets={
        automaticallyAdjustsScrollIndicatorInsets ??
        (usesSystemScrollIndicatorInsets || isWithinContainedTabletSurface
          ? undefined
          : false)
      }
      indicatorStyle={t.scheme === 'dark' ? 'white' : 'black'}
      // Header taps scroll to the top on iPadOS 26, see `List`
      scrollsToTop={IS_IPAD ? false : undefined}
      style={[
        a.w_full,
        animatedStyle,
        isWithinSplitView &&
          web({
            flex: 1,
            overflowY: 'scroll',
            scrollbarWidth: 'thin',
            scrollbarColor: `${t.palette.contrast_100} transparent`,
          }),
        style,
      ]}
      contentContainerStyle={[
        centerOnTablet && {
          width: '100%',
          maxWidth: CENTER_COLUMN_WIDTH,
          alignSelf: 'center',
        },
        /* UIKit centering would also add horizontal insets to the column. */
        centerOnTablet && centerContent && [a.flex_grow, a.justify_center],
        contentContainerStyle,
      ]}
      {...props}>
      {IS_WEB ? (
        <Center ignoreTabletLayoutOffset={ignoreTabletLayoutOffset}>
          {/* @ts-expect-error web only -esb */}
          {children}
        </Center>
      ) : (
        children
      )}
    </Animated.ScrollView>
  )

  return IS_WEB ? (
    scrollView
  ) : (
    <ScrollbarOffsetContext.Provider value={offsetContext}>
      {scrollView}
    </ScrollbarOffsetContext.Provider>
  )
})

/**
 * Utility component to center content within the screen
 */
export const Center = memo(function LayoutCenter({
  children,
  style,
  ignoreTabletLayoutOffset,
  ...props
}: ViewProps & {ignoreTabletLayoutOffset?: boolean}) {
  const {isWithinOffsetView} = useContext(ScrollbarOffsetContext)
  const {gtMobile} = useBreakpoints()
  const centerColumnOffset = useCenterColumnOffset()
  const {isWithinDialog} = useDialogContext()
  const {isWithinSplitView} = useIsWithinSplitView()
  const ctx = useMemo(() => ({isWithinOffsetView: true}), [])
  return (
    <View
      style={[
        a.w_full,
        !isWithinSplitView && a.mx_auto,
        gtMobile && {
          maxWidth: CENTER_COLUMN_WIDTH,
        },
        !isWithinOffsetView &&
          !isWithinSplitView && {
            transform: [
              {
                translateX:
                  !ignoreTabletLayoutOffset && !isWithinDialog
                    ? centerColumnOffset
                    : 0,
              },
              {translateX: web(SCROLLBAR_OFFSET) ?? 0},
            ],
          },
        style,
      ]}
      {...props}>
      <ScrollbarOffsetContext.Provider value={ctx}>
        {children}
      </ScrollbarOffsetContext.Provider>
    </View>
  )
})

/**
 * Only used within `Layout.Screen`, not for reuse
 */
const WebCenterBorders = memo(function LayoutWebCenterBorders() {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const centerColumnOffset = useCenterColumnOffset()
  const tabbed = useTabbedLayout()
  if (!gtMobile) return null
  // EUROSKY: in the tabbed shell the column lies on a sheet.
  if (tabbed) {
    return (
      <Sheet width={CENTER_COLUMN_WIDTH + 2} translateX={centerColumnOffset} />
    )
  }
  return (
    <View
      style={[
        a.fixed,
        a.inset_0,
        a.border_l,
        a.border_r,
        t.atoms.border_contrast_low,
        web({
          width: CENTER_COLUMN_WIDTH + 2,
          left: '50%',
          transform: [
            {translateX: '-50%'},
            {translateX: centerColumnOffset},
            ...a.scrollbar_offset.transform,
          ],
        }),
      ]}
    />
  )
})

/**
 * EUROSKY: the piece of the tabbed shell's sheet that lies over the
 * screen's content (`SheetCover`). Nothing in any other shell.
 */
function WebCenterCover() {
  const {gtMobile} = useBreakpoints()
  const centerColumnOffset = useCenterColumnOffset()
  const tabbed = useTabbedLayout()
  if (!gtMobile || !tabbed) return null
  return (
    <SheetCover
      width={CENTER_COLUMN_WIDTH + 2}
      translateX={centerColumnOffset}
    />
  )
}

const NativeCenterBorders = memo(function LayoutNativeCenterBorders() {
  const t = useTheme()
  return (
    <View
      pointerEvents="none"
      style={[
        a.absolute,
        a.top_0,
        a.bottom_0,
        a.border_l,
        a.border_r,
        t.atoms.border_contrast_low,
        {
          alignSelf: 'center',
          width: CENTER_COLUMN_WIDTH + 2,
          zIndex: 1,
        },
      ]}
    />
  )
})
