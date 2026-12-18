import {useSession} from '#/state/session'
import {useLayoutBreakpoints} from '#/alf'
import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'

export {
  type ShellTab,
  shellTabOf,
  TAB_RAIL_WIDTH,
  TABBED_MENU_WIDTH,
} from './tabs'

/**
 * Whether the tabs show: in the experimental web build, signed in, in a
 * window wide enough for the whole side menu. Anywhere else the shell is
 * the one every build has.
 */
export function useTabbedShell(): boolean {
  const {hasSession} = useSession()
  const {leftNavMinimal} = useLayoutBreakpoints()
  return EXPERIMENTAL_WEB_ENABLED && hasSession && !leftNavMinimal
}
