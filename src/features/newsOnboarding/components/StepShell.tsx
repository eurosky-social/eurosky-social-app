import {ScrollView, View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowLeft_Stroke2_Corner0_Rounded as ArrowLeft} from '#/components/icons/Arrow'
import * as Prompt from '#/components/Prompt'
import {Text} from '#/components/Typography'
import {needsConfirmation} from '../logic/selection'
import {STEPS} from '../state'
import {type DeviceSignals, type StepId} from '../types'

/** What every step screen receives from the flow. */
export type StepProps = {
  device: DeviceSignals
  onBack: () => void
  onContinue: () => void
  devControls?: React.ReactNode
}

/** The centred column every step fits in. */
const MAIN_MAX = 1120

/**
 * The frame every onboarding step shares: back, progress, title, content, an
 * optional aside (after the content, or as its right half), and Skip /
 * Continue.
 * Steps that pass `count` ask “Are you sure?” before moving on with fewer
 * than three, whether by Continue or Skip.
 */
export function StepShell({
  step,
  title,
  subtitle,
  header,
  footerNote,
  count,
  confirmDescription,
  continueLabel,
  onBack,
  onContinue,
  aside,
  split = false,
  devControls,
  children,
}: {
  step: StepId
  title: string
  subtitle?: string
  /** Under the title: a counter, a nudge, a note. */
  header?: React.ReactNode
  /** What skipping gives, beside the buttons. */
  footerNote?: string
  /** Picks so far, for steps that nudge; omit to never ask. */
  count?: number
  confirmDescription?: string
  continueLabel?: string
  onBack: () => void
  onContinue: () => void
  aside?: React.ReactNode
  /**
   * Beside the content as the right half of the column (from tablet width),
   * instead of after it. Narrower screens drop a split aside.
   */
  split?: boolean
  devControls?: React.ReactNode
  children: React.ReactNode
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {gtMobile} = useBreakpoints()
  const confirmControl = Prompt.usePromptControl()
  const index = STEPS.indexOf(step)
  const splitView = split && gtMobile && !!aside

  const proceed = () => {
    if (count !== undefined && needsConfirmation(count)) {
      confirmControl.open()
    } else {
      onContinue()
    }
  }

  return (
    <View style={[a.flex_1]}>
      <View
        style={[
          a.flex_row,
          a.align_center,
          a.gap_sm,
          a.px_lg,
          a.py_sm,
          {minHeight: 56},
        ]}>
        <Button
          testID="onboardingBack"
          label={l`Back`}
          color="secondary"
          variant="ghost"
          shape="round"
          size="small"
          onPress={onBack}>
          <ButtonIcon icon={ArrowLeft} size="lg" />
        </Button>
        <View style={[a.flex_1]} />
        {devControls}
      </View>

      <View
        accessibilityRole="progressbar"
        accessibilityLabel={l`Step ${index + 1} of ${STEPS.length}`}
        accessibilityHint={l`Shows your progress through setup`}
        style={[a.flex_row, a.gap_xs, a.px_lg]}>
        {STEPS.map((id, i) => (
          <View
            key={id}
            style={[
              a.flex_1,
              a.rounded_full,
              {height: 4},
              i <= index
                ? {backgroundColor: t.palette.primary_500}
                : t.atoms.bg_contrast_100,
            ]}
          />
        ))}
      </View>

      <ScrollView
        style={[a.flex_1]}
        contentContainerStyle={[
          a.flex_row,
          a.justify_center,
          a.px_lg,
          gtMobile ? a.py_2xl : a.py_xl,
        ]}>
        <View style={[a.flex_1, a.gap_xl, {maxWidth: MAIN_MAX, minWidth: 0}]}>
          <View style={[a.gap_sm]}>
            <Text
              accessibilityRole="header"
              style={[
                a.font_bold,
                gtMobile ? a.text_4xl : a.text_3xl,
                a.leading_tight,
              ]}>
              {title}
            </Text>
            {subtitle && (
              <Text
                style={[
                  a.text_md,
                  a.leading_snug,
                  t.atoms.text_contrast_medium,
                ]}>
                {subtitle}
              </Text>
            )}
            {header}
          </View>
          {splitView ? (
            /* Two halves of the same column; the aside stays in view. */
            <View style={[a.flex_row, a.align_start, a.gap_lg]}>
              <View style={[a.flex_1, a.gap_xl, {minWidth: 0}]}>
                {children}
              </View>
              <View
                testID="onboardingAside"
                style={[
                  a.flex_1,
                  {minWidth: 0},
                  web({position: 'sticky', top: 0}),
                ]}>
                {aside}
              </View>
            </View>
          ) : (
            <>
              {children}
              {!split && aside}
            </>
          )}
        </View>
      </ScrollView>

      <View
        style={[
          a.border_t,
          a.px_lg,
          a.py_md,
          t.atoms.border_contrast_low,
          t.atoms.bg,
        ]}>
        <View
          style={[
            a.w_full,
            a.gap_md,
            gtMobile ? [a.flex_row, a.align_center] : a.flex_col,
            {maxWidth: MAIN_MAX},
            a.mx_auto,
          ]}>
          {footerNote ? (
            <Text
              style={[
                a.flex_1,
                a.text_sm,
                a.leading_snug,
                t.atoms.text_contrast_medium,
              ]}>
              {footerNote}
            </Text>
          ) : (
            gtMobile && <View style={[a.flex_1]} />
          )}
          <View style={[a.flex_row, a.gap_sm]}>
            <Button
              testID="onboardingSkip"
              label={l`Skip`}
              color="secondary"
              size="large"
              onPress={proceed}
              style={[!gtMobile && a.flex_1]}>
              <ButtonText>{l`Skip`}</ButtonText>
            </Button>
            <Button
              testID="onboardingContinue"
              label={continueLabel ?? l`Continue`}
              color="primary"
              size="large"
              onPress={proceed}
              style={[!gtMobile ? a.flex_1 : {minWidth: 160}]}>
              <ButtonText>{continueLabel ?? l`Continue`}</ButtonText>
            </Button>
          </View>
        </View>
      </View>

      <Prompt.Basic
        control={confirmControl}
        title={l`Are you sure?`}
        description={confirmDescription}
        confirmButtonCta={l`Yes`}
        cancelButtonCta={l`No`}
        onConfirm={onContinue}
      />
    </View>
  )
}
