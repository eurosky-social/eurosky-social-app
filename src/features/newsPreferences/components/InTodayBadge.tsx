import {View} from 'react-native'
import Animated, {useReducedMotion, ZoomIn} from 'react-native-reanimated'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {CheckThick_Stroke2_Corner0_Rounded as Check} from '#/components/icons/Check'
import {Text} from '#/components/Typography'

/**
 * A solid “Added” badge that pops in when something is added, so
 * each choice lands as a moment rather than a quiet tick.
 */
export function InTodayBadge({
  size = 'medium',
  label,
}: {
  size?: 'small' | 'medium' | 'large'
  /** Instead of “Added”, such as “Home”. */
  label?: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const reduceMotion = useReducedMotion()
  const text = label ?? l({message: 'Added', context: 'badge on a chosen item'})
  const height = size === 'large' ? 40 : size === 'medium' ? 30 : 24
  return (
    <Animated.View
      entering={reduceMotion ? undefined : ZoomIn.springify().damping(11)}
      style={[a.self_start]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.rounded_full,
          {
            height,
            gap: size === 'large' ? 8 : 5,
            paddingLeft: size === 'large' ? 10 : 7,
            paddingRight: size === 'large' ? 16 : 11,
            backgroundColor: t.palette.primary_500,
          },
        ]}>
        <View
          style={[
            a.align_center,
            a.justify_center,
            a.rounded_full,
            {
              width: height - 10,
              height: height - 10,
              backgroundColor: t.palette.white,
            },
          ]}>
          <Check
            width={size === 'large' ? 18 : 12}
            fill={t.palette.primary_500}
          />
        </View>
        <Text
          style={[
            size === 'large' ? a.text_md : a.text_sm,
            a.font_bold,
            {color: t.palette.white},
          ]}>
          {text}
        </Text>
      </View>
    </Animated.View>
  )
}
