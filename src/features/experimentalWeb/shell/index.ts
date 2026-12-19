import {useBreakpoints, useLayoutBreakpoints, useTheme} from '#/alf'
import {useTabbedShell} from './context'
import {type TabbedLayout, tabbedLayout} from './tabs'

export {useTabbedShell} from './context'
export {
  COLUMN_GAP,
  MENU_ICONS_WIDTH,
  MENU_WIDTH,
  SHEET_GAP,
  SHEET_RADIUS,
  SHELL_TOP_VAR,
  type ShellTab,
  shellTabOf,
  type TabbedLayout,
  TOP_BAR_HEIGHT,
} from './tabs'

/**
 * How the tabbed shell is laid out in this window (`tabbedLayout`), or
 * undefined where the shell is the one every build has.
 */
export function useTabbedLayout(): TabbedLayout | undefined {
  const tabbed = useTabbedShell()
  const {gtMobile} = useBreakpoints()
  const {rightNavVisible, leftNavMinimal} = useLayoutBreakpoints()
  return tabbed
    ? tabbedLayout({gtMobile, rightNavVisible, leftNavMinimal})
    : undefined
}

/**
 * The colours of the tabbed shell's two levels. The page is what the menu
 * and the top bar stand on; a sheet lies on it and holds a column. A sheet
 * is the app's own background, so nothing a screen draws has to change, and
 * the page is the step away from it that sets the sheet off: darker in the
 * light and dim themes, and the first step up from black in the dark one,
 * whose background cannot be gone under.
 */
export function useShellColours() {
  const t = useTheme()
  return {
    page:
      t.name === 'light'
        ? t.palette.contrast_50
        : t.name === 'dim'
          ? '#0E0E0E'
          : t.palette.contrast_25,
    sheet: t.atoms.bg.backgroundColor,
    line: t.atoms.border_contrast_low.borderColor,
    /** Behind something on the page that the pointer is over. */
    hover:
      t.name === 'light'
        ? 'rgba(255, 255, 255, 0.6)'
        : 'rgba(255, 255, 255, 0.07)',
    /** What lifts a sheet off the page. Next to nothing shows on a dark page. */
    sheetShadow:
      t.name === 'light'
        ? '0 1px 2px rgba(33, 33, 33, 0.06), 0 14px 32px rgba(33, 33, 33, 0.08)'
        : '0 18px 40px rgba(0, 0, 0, 0.45)',
    /** What lifts a card off a sheet or the page. */
    cardShadow:
      t.name === 'light'
        ? '0 1px 2px rgba(33, 33, 33, 0.08), 0 4px 12px rgba(33, 33, 33, 0.06)'
        : '0 6px 16px rgba(0, 0, 0, 0.35)',
  }
}
