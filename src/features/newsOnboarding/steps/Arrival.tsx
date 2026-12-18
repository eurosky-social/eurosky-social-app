import {useEffect} from 'react'
import {View} from 'react-native'
import Animated, {
  FadeIn,
  FadeInDown,
  useReducedMotion,
} from 'react-native-reanimated'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'
import {topicByCode} from '../data/topics'
import {placeById, placeName} from '../logic/places'
import {
  effectivePlaces,
  effectiveTopics,
  labelLanguage,
} from '../logic/selection'
import {type Selection} from '../types'

/** How long the moment holds before Home takes over. */
const HOLD_MS = 1400
const HOLD_REDUCED_MS = 900

/**
 * The “Your news is ready” beat: the reader's topics and places settle in,
 * then the flow hands over to their front page. Without motion it is a still
 * frame that fades.
 */
export function Arrival({
  selection,
  onDone,
}: {
  selection: Selection
  onDone: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const reducedMotion = useReducedMotion()
  const german = labelLanguage(selection.appLanguage) === 'de'

  useEffect(() => {
    const timer = setTimeout(onDone, reducedMotion ? HOLD_REDUCED_MS : HOLD_MS)
    return () => clearTimeout(timer)
  }, [onDone, reducedMotion])

  const labels = [
    ...(selection.topics.length
      ? selection.topics
      : effectiveTopics(selection)
    ).map(code => {
      const topic = topicByCode(code)
      return topic ? (german ? topic.shortLabel.de : topic.shortLabel.en) : code
    }),
    ...(selection.places.length
      ? selection.places
      : effectivePlaces(selection)
    ).map(id => {
      const place = placeById(id)
      return place ? placeName(place, selection.appLanguage) : id
    }),
  ].slice(0, 10)

  return (
    <View
      testID="onboardingArrival"
      accessibilityLiveRegion="polite"
      style={[a.flex_1, a.align_center, a.justify_center, a.gap_xl, a.p_xl]}>
      <Animated.View
        entering={reducedMotion ? FadeIn : FadeInDown.duration(400)}>
        <Text
          accessibilityRole="header"
          style={[a.text_5xl, a.font_bold, a.text_center, a.leading_tight]}>
          {l`Your news is ready`}
        </Text>
      </Animated.View>
      <View
        style={[
          a.flex_row,
          a.flex_wrap,
          a.justify_center,
          a.gap_sm,
          {maxWidth: 560},
        ]}>
        {labels.map((label, i) => (
          <Animated.View
            key={`${i}-${label}`}
            entering={
              reducedMotion
                ? FadeIn
                : FadeInDown.delay(150 + i * 70).duration(350)
            }>
            <Text
              style={[
                a.text_md,
                a.font_semi_bold,
                a.rounded_full,
                a.px_lg,
                a.py_sm,
                t.atoms.bg_contrast_900,
                t.atoms.text_inverted,
              ]}>
              {label}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  )
}
