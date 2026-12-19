/**
 * EUROSKY: the shell of the experimental web build, signed in.
 *
 * A bar runs across the top of the window at every width (`TopBar`): the
 * logo, a switch between the tabs, search, Settings and the account. Under
 * it, at the window's left edge, the side menu holds the menu of the tab
 * that is open; the center column and the right column sit together in the
 * middle of what is left.
 *
 * A tab is a part of the app with a menu of its own: Social is the posts
 * and everything around them, Minis is the small apps.
 */
export type ShellTab = 'social' | 'minis'

/** How tall the bar across the top of the window is. */
export const TOP_BAR_HEIGHT = 60

/** The space between the top bar and the sheets under it, in a wide window. */
export const SHEET_GAP = 16

/** How round the corners of a sheet are. */
export const SHEET_RADIUS = 20

/** How wide the side menu is with its labels. */
export const MENU_WIDTH = 176

/** How wide the side menu is as a strip of icons. */
export const MENU_ICONS_WIDTH = 68

/** The space between the center column and the right column. */
export const COLUMN_GAP = 24

/** The center column's width, which `CENTER_COLUMN_WIDTH` is in this build. */
const COLUMN_WIDTH = 720

/**
 * The CSS variable that holds where the page starts under the top bar, set
 * while the bar is on the page (`TopBar`). What sticks to the top of the
 * window stops there (`STICKY_TOP` in `#/components/Layout/const`).
 */
export const SHELL_TOP_VAR = '--shell-top'

/** The screens of the Minis tab; every other screen is Social's. */
const MINIS_ROUTES = ['Apps', 'TileApp', 'Journeys', 'Weather']

/** The tab a screen belongs to, by the name the navigator knows it by. */
export function shellTabOf(routeName: string): ShellTab {
  return MINIS_ROUTES.includes(routeName) ? 'minis' : 'social'
}

export type TabbedLayout = {
  /** The side menu: with labels, as icons, or left out (a phone has a bottom bar). */
  menu: 'full' | 'icons' | 'none'
  /** How wide the side menu is. */
  menuWidth: number
  /** How wide the right column is, or 0 where there is no room for one. */
  rightColumnWidth: number
  /**
   * How far the center column sits from the middle of the window. The
   * column and the right column are centered together in the room beside
   * the menu, so this is half the menu less half of what the right column
   * takes.
   */
  centerOffset: number
  /** Where the page starts: under the top bar, and under a gap where there are sheets. */
  top: number
}

/**
 * How the shell is laid out, by which of the app's breakpoints the window
 * is past (`BREAKPOINTS` in `#/alf/breakpoints.shared`).
 */
export function tabbedLayout({
  gtMobile,
  rightNavVisible,
  leftNavMinimal,
}: {
  /** 800 px and wider. */
  gtMobile: boolean
  /** 1100 px and wider. */
  rightNavVisible: boolean
  /** 1300 px and narrower. */
  leftNavMinimal: boolean
}): TabbedLayout {
  if (!gtMobile) {
    return {
      menu: 'none',
      menuWidth: 0,
      rightColumnWidth: 0,
      centerOffset: 0,
      top: TOP_BAR_HEIGHT,
    }
  }
  const menu = leftNavMinimal ? 'icons' : 'full'
  const menuWidth = menu === 'full' ? MENU_WIDTH : MENU_ICONS_WIDTH
  const rightColumnWidth = !rightNavVisible ? 0 : menu === 'full' ? 300 : 250
  const rightColumnRoom = rightColumnWidth ? COLUMN_GAP + rightColumnWidth : 0
  return {
    menu,
    menuWidth,
    rightColumnWidth,
    centerOffset: (menuWidth - rightColumnRoom) / 2,
    top: TOP_BAR_HEIGHT + SHEET_GAP,
  }
}

/**
 * How much room is left over in a window, given a layout: the space on
 * each side of the columns, between the menu and the window's right edge.
 * Never negative in a window the layout is meant for.
 */
export function tabbedMargin(layout: TabbedLayout, windowWidth: number) {
  const rightColumnRoom = layout.rightColumnWidth
    ? COLUMN_GAP + layout.rightColumnWidth
    : 0
  return (windowWidth - layout.menuWidth - COLUMN_WIDTH - rightColumnRoom) / 2
}
