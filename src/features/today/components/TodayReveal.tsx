import {useEffect, useState} from 'react'
import Animated, {SlideOutUp, useReducedMotion} from 'react-native-reanimated'

import {atoms as a, useTheme, web} from '#/alf'
import {ReadyMessage} from '#/features/newsPreferences/components/Preparing'
import {celebrate} from '../celebrate'
import {WindowLayer} from './WindowLayer'

/** How long the curtain stays before it lifts. */
const HOLD_MS = 350

/**
 * The first Today after setup opens behind the same “ready” curtain that
 * setup ended on, covering the whole window, navigation included, so the
 * hand-over is seamless. Then it lifts away to show the page. Once only.
 */
export function TodayReveal(_props: {name?: string}) {
  const t = useTheme()
  const reduceMotion = useReducedMotion()
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const id = setTimeout(() => {
      setShown(false)
      /* Confetti as the page appears, unless the reader prefers stillness. */
      if (!reduceMotion) celebrate()
    }, HOLD_MS)
    return () => clearTimeout(id)
  }, [reduceMotion])
  return (
    <WindowLayer>
      {shown && (
        <Animated.View
          exiting={reduceMotion ? undefined : SlideOutUp.duration(700)}
          style={[
            a.absolute,
            a.inset_0,
            a.align_center,
            a.justify_center,
            a.px_xl,
            {zIndex: 10000, backgroundColor: t.palette.primary_500},
            web({position: 'fixed'}),
          ]}>
          <ReadyMessage animate={false} />
        </Animated.View>
      )}
    </WindowLayer>
  )
}
