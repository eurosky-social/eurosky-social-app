import {useRef, useState} from 'react'
import {type GestureResponderEvent, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {formatClock, fraction} from '../format'

const TRACK_HEIGHT = 4
const THUMB_SIZE = 14
/** Vertical room around the track that still takes the touch. */
const HIT_PADDING = 12

/**
 * The episode's timeline: tap or drag to move through it. The new position is
 * sent once, on release, so dragging does not make the audio stutter.
 */
export function Scrubber({
  position,
  duration,
  onSeek,
  step = 15,
}: {
  position: number
  duration: number
  onSeek: (seconds: number) => void
  /** Seconds one press of an arrow key or one screen-reader swipe moves by. */
  step?: number
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const trackRef = useRef<React.ComponentRef<typeof View>>(null)
  /**
   * The touch in progress. The track is measured as it starts, and the answer
   * comes back a moment later, by which time a quick tap may already be over,
   * so the touch remembers where the finger last was and whether it has lifted.
   */
  const touch = useRef({
    active: false,
    measured: false,
    pageX: 0,
    left: 0,
    width: 0,
  })
  const [dragFraction, setDragFraction] = useState<number | null>(null)

  const known = duration > 0
  const shownFraction = dragFraction ?? fraction(position, duration)
  const shownPosition =
    dragFraction !== null ? dragFraction * duration : position

  const touchFraction = () => {
    const {pageX, left, width} = touch.current
    if (width <= 0) return null
    return Math.max(0, Math.min(1, (pageX - left) / width))
  }

  const commit = () => {
    const end = touchFraction()
    setDragFraction(null)
    if (end !== null && known) onSeek(end * duration)
  }

  const onGrant = (e: GestureResponderEvent) => {
    const current = {
      active: true,
      measured: false,
      pageX: e.nativeEvent.pageX,
      left: 0,
      width: 0,
    }
    touch.current = current
    trackRef.current?.measure(
      (
        _x: number,
        _y: number,
        width: number,
        _height: number,
        left: number,
      ) => {
        // A newer touch has started, or this one was taken away.
        if (touch.current !== current) return
        current.left = left
        current.width = width
        current.measured = true
        if (current.active) {
          setDragFraction(touchFraction())
        } else {
          // The finger lifted before the measurement arrived: seek now.
          commit()
        }
      },
    )
  }

  const onMove = (e: GestureResponderEvent) => {
    touch.current.pageX = e.nativeEvent.pageX
    if (touch.current.measured) setDragFraction(touchFraction())
  }

  const onRelease = (e: GestureResponderEvent) => {
    touch.current.pageX = e.nativeEvent.pageX
    touch.current.active = false
    if (touch.current.measured) commit()
  }

  const onTerminate = () => {
    // Replaced, so a measurement still on its way is ignored.
    touch.current = {...touch.current, active: false}
    setDragFraction(null)
  }

  return (
    <View style={[a.gap_xs]}>
      <View
        ref={trackRef}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={l`Position in the episode`}
        accessibilityHint={l`Swipe up or down to move through the episode`}
        accessibilityValue={{text: formatClock(shownPosition)}}
        accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
        onAccessibilityAction={e => {
          if (!known) return
          const delta = e.nativeEvent.actionName === 'increment' ? step : -step
          onSeek(Math.max(0, Math.min(duration, position + delta)))
        }}
        onStartShouldSetResponder={() => known}
        onMoveShouldSetResponder={() => known}
        onResponderTerminationRequest={() => false}
        onResponderGrant={onGrant}
        onResponderMove={onMove}
        onResponderRelease={onRelease}
        onResponderTerminate={onTerminate}
        style={[
          a.justify_center,
          {
            height: TRACK_HEIGHT + HIT_PADDING * 2,
            cursor: known ? 'pointer' : 'auto',
          },
        ]}>
        <View
          style={[
            a.rounded_full,
            a.overflow_hidden,
            t.atoms.bg_contrast_100,
            {height: TRACK_HEIGHT},
          ]}>
          <View
            style={[
              a.h_full,
              {
                width: `${shownFraction * 100}%`,
                backgroundColor: t.palette.primary_500,
              },
            ]}
          />
        </View>
        {known && (
          <View
            pointerEvents="none"
            style={[
              a.absolute,
              a.rounded_full,
              {
                width: THUMB_SIZE,
                height: THUMB_SIZE,
                top: HIT_PADDING + TRACK_HEIGHT / 2 - THUMB_SIZE / 2,
                left: `${shownFraction * 100}%`,
                marginLeft: -THUMB_SIZE / 2,
                backgroundColor: t.palette.primary_500,
              },
            ]}
          />
        )}
      </View>
      <View style={[a.flex_row, a.justify_between]}>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium, TABULAR]}>
          {formatClock(shownPosition)}
        </Text>
        <Text style={[a.text_xs, t.atoms.text_contrast_medium, TABULAR]}>
          {known ? `-${formatClock(duration - shownPosition)}` : '--:--'}
        </Text>
      </View>
    </View>
  )
}

/** Digits of one width, so the clock does not shift as it counts. */
const TABULAR = {fontVariant: ['tabular-nums' as const]}
