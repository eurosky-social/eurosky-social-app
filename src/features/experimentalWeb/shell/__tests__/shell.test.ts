import {describe, expect, it} from '@jest/globals'

import {BREAKPOINTS} from '#/alf/breakpoints.shared'
import {shellTabOf, TAB_RAIL_WIDTH, TABBED_MENU_WIDTH} from '../tabs'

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

describe('the rail and the menu', () => {
  it('end before the wide center column starts, in the narrowest window', () => {
    // The experimental build's column, which the tabs only ever stand beside.
    const column = 680
    const columnStartsAt = (BREAKPOINTS.tablet - column) / 2
    expect(TAB_RAIL_WIDTH + TABBED_MENU_WIDTH).toBeLessThanOrEqual(
      columnStartsAt,
    )
  })
})
