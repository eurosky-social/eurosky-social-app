import {describe, expect, it} from '@jest/globals'

import {BREAKPOINTS} from '#/alf/breakpoints.shared'
import {
  MENU_ICONS_WIDTH,
  MENU_WIDTH,
  SHEET_GAP,
  shellTabOf,
  tabbedLayout,
  tabbedMargin,
  TOP_BAR_HEIGHT,
} from '../tabs'

/** The layout of a window of a given width, by the app's breakpoints. */
function layoutAt(width: number) {
  return tabbedLayout({
    gtMobile: width >= BREAKPOINTS.mobile,
    rightNavVisible: width >= BREAKPOINTS.rightNav,
    leftNavMinimal: width <= BREAKPOINTS.tablet,
  })
}

describe('shellTabOf', () => {
  it('gives the Minis tab its own screens', () => {
    expect(shellTabOf('Apps')).toBe('minis')
    expect(shellTabOf('TileApp')).toBe('minis')
    expect(shellTabOf('Journeys')).toBe('minis')
    expect(shellTabOf('Weather')).toBe('minis')
  })

  it('gives every other screen to Social', () => {
    expect(shellTabOf('Home')).toBe('social')
    expect(shellTabOf('NewsFeed')).toBe('social')
    expect(shellTabOf('Notifications')).toBe('social')
    expect(shellTabOf('Messages')).toBe('social')
    expect(shellTabOf('Settings')).toBe('social')
  })
})

describe('tabbedLayout', () => {
  it('has no side menu and no right column on a phone', () => {
    expect(layoutAt(390)).toEqual({
      menu: 'none',
      menuWidth: 0,
      rightColumnWidth: 0,
      centerOffset: 0,
      top: TOP_BAR_HEIGHT,
    })
  })

  it('has a menu of icons and no right column in a narrow window', () => {
    const layout = layoutAt(880)
    expect(layout.menu).toBe('icons')
    expect(layout.rightColumnWidth).toBe(0)
    // The column moves over by half the menu, to sit in the middle of the rest.
    expect(layout.centerOffset).toBe(MENU_ICONS_WIDTH / 2)
    expect(layout.top).toBe(TOP_BAR_HEIGHT + SHEET_GAP)
  })

  it('keeps the menu as icons where the right column first fits', () => {
    const layout = layoutAt(1100)
    expect(layout.menu).toBe('icons')
    expect(layout.rightColumnWidth).toBe(250)
  })

  it('has the whole menu and the wide right column in a wide window', () => {
    const layout = layoutAt(1440)
    expect(layout.menu).toBe('full')
    expect(layout.menuWidth).toBe(MENU_WIDTH)
    expect(layout.rightColumnWidth).toBe(300)
  })

  it('leaves room on both sides in the narrowest window of each layout', () => {
    for (const width of [
      BREAKPOINTS.mobile,
      BREAKPOINTS.rightNav - 1,
      BREAKPOINTS.rightNav,
      BREAKPOINTS.tablet,
      BREAKPOINTS.tablet + 1,
    ]) {
      expect(tabbedMargin(layoutAt(width), width)).toBeGreaterThanOrEqual(0)
    }
  })
})
