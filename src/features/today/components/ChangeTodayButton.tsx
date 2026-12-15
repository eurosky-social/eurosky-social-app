import {useLingui} from '@lingui/react/macro'

import {atoms as a, web} from '#/alf'
import {SettingsSliderVertical_Stroke2_Corner0_Rounded as Sliders} from '#/components/icons/SettingsSlider'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'
import {HoverPressable} from '#/features/newsPreferences/components/parts'

/**
 * Opens the reader's news preferences over Today: a quiet link beside the
 * edition.
 */
export function ChangeTodayButton({onPress}: {onPress: () => void}) {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const label = l({message: 'Edit', context: 'edit what is in Today'})
  return (
    <HoverPressable
      testID="changeToday"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={l`Opens your news preferences`}
      onPress={onPress}
      style={({hovered, pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_xs,
        a.rounded_full,
        {
          minHeight: 44,
          paddingHorizontal: 12,
          backgroundColor:
            hovered || pressed ? surfaces.accent.surface : 'transparent',
        },
        web({cursor: 'pointer'}),
      ]}>
      <Sliders size="sm" fill={surfaces.accent.body} />
      <Text
        style={[a.text_sm, a.font_semi_bold, {color: surfaces.accent.body}]}>
        {label}
      </Text>
    </HoverPressable>
  )
}
