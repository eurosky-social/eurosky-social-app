import {Pressable} from 'react-native'

import {atoms as a, useTheme, web} from '#/alf'
import {Wrench_Stroke2_Corner2_Rounded as Wrench} from '#/components/icons/Wrench'
import {Text} from '#/components/Typography'
import {useDevPanelAllowed, useDevPanelState} from '../state'

/**
 * The sidebar switch for the dev panel, under You. Its strings are not
 * translated: the panel is temporary and EUR-871 removes it before release.
 */
export function DevPanelToggle({minimal}: {minimal: boolean}) {
  const t = useTheme()
  const allowed = useDevPanelAllowed()
  const {open, toggle} = useDevPanelState()
  if (!allowed) return null
  const label = 'Dev panel'
  return (
    <Pressable
      testID="devPanelToggle"
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint="Shows or hides the dev panel at the bottom right"
      accessibilityState={{checked: open}}
      onPress={toggle}
      style={({pressed}) => [
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.mt_md,
        a.px_sm,
        a.py_xs,
        a.rounded_sm,
        {
          alignSelf: 'flex-start',
          borderWidth: 1,
          borderStyle: open ? 'solid' : 'dashed',
          borderColor: open ? t.palette.contrast_500 : t.palette.contrast_300,
          backgroundColor: open ? t.palette.contrast_50 : 'transparent',
          opacity: pressed ? 0.7 : 1,
        },
        web({cursor: 'pointer'}),
      ]}>
      <Wrench
        size="sm"
        fill={open ? t.palette.contrast_900 : t.palette.contrast_600}
      />
      {!minimal && (
        <Text
          style={[
            a.text_sm,
            a.font_semi_bold,
            open ? t.atoms.text : t.atoms.text_contrast_medium,
          ]}>
          {open ? 'Dev panel: on' : 'Dev panel'}
        </Text>
      )}
    </Pressable>
  )
}
