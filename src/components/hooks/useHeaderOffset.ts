import {useWindowDimensions} from 'react-native'
import {useSafeAreaInsets} from 'react-native-safe-area-context'

import {useBreakpoints} from '#/alf'
import {IS_NATIVE, IS_WEB} from '#/env'
import {useTabbedShell} from '#/features/experimentalWeb/shell'

export function useHeaderOffset() {
  const {gtMobile} = useBreakpoints()
  const {fontScale} = useWindowDimensions()
  const insets = useSafeAreaInsets()
  /*
   * EUROSKY: in the tabbed shell of the experimental web build the logo row
   * is the shell's top bar, which the page already starts under, so the
   * header is the feed tabs alone.
   */
  const tabbed = useTabbedShell()
  if (gtMobile && IS_WEB) {
    return 0
  }
  const navBarHeight = tabbed ? 0 : 52 + (IS_NATIVE ? insets.top : 0)
  const tabBarPad = 10 + 10 + 3 // padding + border
  const normalLineHeight = 20 // matches tab bar
  const tabBarText = normalLineHeight * fontScale
  return navBarHeight + tabBarPad + tabBarText - 4 // for some reason, this calculation is wrong by 4 pixels, which we adjust
}
