import {View} from 'react-native'

import {atoms as a, useTheme} from '#/alf'
import {
  Circle_Stroke2_Corner0_Rounded as CircleIcon,
  CircleCheck_Stroke2_Corner0_Rounded as CircleCheckIcon,
} from '#/components/icons/Circle'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'

export type ProgressStep = {
  label: string
  /** Extra detail, shown only while the step is the active one. */
  hint?: string
}

/**
 * A checklist for a multi-step background task: steps before `active` are
 * ticked off, the active one spins, and the rest wait their turn.
 */
export function ProgressSteps({
  steps,
  active,
}: {
  steps: ProgressStep[]
  /** Index of the step in progress. Pass `steps.length` when all are done. */
  active: number
}) {
  const t = useTheme()
  return (
    <View
      style={[
        a.w_full,
        a.gap_md,
        a.p_lg,
        a.rounded_md,
        a.border,
        t.atoms.bg_contrast_25,
        t.atoms.border_contrast_low,
      ]}>
      {steps.map(({label, hint}, index) => {
        const isDone = index < active
        const isActive = index === active
        return (
          <View key={label} style={[a.flex_row, a.gap_sm]}>
            <View style={[a.pt_2xs]}>
              {isDone ? (
                <CircleCheckIcon size="sm" fill={t.palette.positive_500} />
              ) : isActive ? (
                <Loader size="sm" />
              ) : (
                <CircleIcon size="sm" fill={t.palette.contrast_300} />
              )}
            </View>
            <View style={[a.flex_1, a.gap_2xs]}>
              <Text
                style={[
                  a.text_md,
                  a.leading_snug,
                  isActive && a.font_semi_bold,
                  !isDone && !isActive && t.atoms.text_contrast_medium,
                ]}>
                {label}
              </Text>
              {isActive && hint && (
                <Text
                  style={[
                    a.text_sm,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {hint}
                </Text>
              )}
            </View>
          </View>
        )
      })}
    </View>
  )
}
