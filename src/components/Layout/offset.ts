import {useLayoutBreakpoints} from '#/alf'
import {CENTER_COLUMN_OFFSET} from '#/components/Layout/const'
import {useTabbedLayout} from '#/features/experimentalWeb/shell'

/**
 * How far the center column sits from the middle of the window, in pixels.
 * Everything that lines up with the column moves by the same amount.
 *
 * In the tablet breakpoint the column moves left to make room for the right
 * column. EUROSKY: the tabbed shell of the experimental web build has its
 * side menu at the window's edge and places the column by its own rule
 * (`tabbedLayout`).
 */
export function useCenterColumnOffset(): number {
  const {centerColumnOffset} = useLayoutBreakpoints()
  const tabbed = useTabbedLayout()
  if (tabbed) return tabbed.centerOffset
  return centerColumnOffset ? CENTER_COLUMN_OFFSET : 0
}
