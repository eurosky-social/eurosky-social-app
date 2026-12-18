/**
 * EUROSKY: the shell of the experimental web build in a wide window.
 *
 * A rail of tabs stands at the window's left edge (`TabRail`), and beside
 * it the side menu, which holds the menu of the tab that is open. The menu
 * no longer hangs off the center column, so the column is wider
 * (`CENTER_COLUMN_WIDTH`) and still sits in the middle of the window, with
 * the right column beside it.
 *
 * A tab is a part of the app with a menu of its own: Social is the posts
 * and everything around them, Minis is the small apps.
 */
export type ShellTab = 'social' | 'minis'

/** How wide the rail of tabs is. */
export const TAB_RAIL_WIDTH = 64

/**
 * How wide the side menu is beside the rail. With the rail it has to end
 * before the center column starts in the narrowest window the tabs show in.
 */
export const TABBED_MENU_WIDTH = 232

/** The screens of the Minis tab; every other screen is Social's. */
const MINIS_ROUTES = ['Apps', 'TileApp', 'Journeys', 'Weather']

/** The tab a screen belongs to, by the name the navigator knows it by. */
export function shellTabOf(routeName: string): ShellTab {
  return MINIS_ROUTES.includes(routeName) ? 'minis' : 'social'
}
