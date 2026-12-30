import {useContext, useEffect, useState} from 'react'
import {NavigationContext} from '@react-navigation/native'

/**
 * Whether the screen this is rendered in is the one being looked at. A
 * screen that is left (another tab, a screen pushed over it) stays mounted,
 * and so would a tile running in it, sound and all: whatever runs a tile
 * asks this and puts the tile away when it turns false.
 *
 * True where there is no screen to ask (the composer's preview can be
 * rendered outside the navigator), which is why this is not React
 * Navigation's `useIsFocused`: that one throws there.
 */
export function useIsScreenFocused(): boolean {
  const navigation = useContext(NavigationContext)
  const [focused, setFocused] = useState(() => navigation?.isFocused() ?? true)
  useEffect(() => {
    if (!navigation) {
      setFocused(true)
      return
    }
    setFocused(navigation.isFocused())
    const offFocus = navigation.addListener('focus', () => setFocused(true))
    const offBlur = navigation.addListener('blur', () => setFocused(false))
    return () => {
      offFocus()
      offBlur()
    }
  }, [navigation])
  return focused
}
