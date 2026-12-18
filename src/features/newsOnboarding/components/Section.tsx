import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Text} from '#/components/Typography'

/** A titled group of choices within a step. */
export function Section({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.gap_md]}>
      <View style={[a.gap_2xs]}>
        <Text
          accessibilityRole="header"
          style={[a.text_lg, a.font_semi_bold, a.leading_tight]}>
          {title}
        </Text>
        {hint && (
          <Text
            style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
            {hint}
          </Text>
        )}
      </View>
      {children}
    </View>
  )
}

/** Pills laid out in wrapping rows. */
export function PillRow({
  label,
  hint,
  children,
}: {
  label: string
  /** Defaults to “Select as many as you like”. */
  hint?: string
  children: React.ReactNode
}) {
  const {t: l} = useLingui()
  hint ??= l`Select as many as you like`
  return (
    <View
      accessibilityRole="list"
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={[a.flex_row, a.flex_wrap, a.gap_sm]}>
      {children}
    </View>
  )
}
