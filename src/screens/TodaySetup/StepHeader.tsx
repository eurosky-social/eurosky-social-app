import {View} from 'react-native'

import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

/** A page's heading and what it is for. */
export function StepHeader({title, lead}: {title: string; lead?: string}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  return (
    <View style={[a.gap_sm]}>
      <Text
        accessibilityRole="header"
        style={[
          t.atoms.text,
          {fontWeight: '800'},
          gtMobile
            ? {fontSize: 44, lineHeight: 48, letterSpacing: -1.2}
            : {fontSize: 32, lineHeight: 36, letterSpacing: -0.8},
        ]}>
        {title}
      </Text>
      {lead && (
        <Text
          style={[
            gtMobile ? a.text_xl : a.text_lg,
            a.leading_snug,
            t.atoms.text_contrast_high,
            {maxWidth: 640},
          ]}>
          {lead}
        </Text>
      )}
    </View>
  )
}
