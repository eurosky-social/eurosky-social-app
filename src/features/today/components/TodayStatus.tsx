import {ActivityIndicator, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {DutchTimeoutError} from '#/features/news/dutch/errors'

/**
 * Today's stories on their way, saying so once they have taken a while, so a
 * slow news service reads as slow rather than stuck.
 */
export function TodayLoading({slow = false}: {slow?: boolean}) {
  const t = useTheme()
  return (
    <View testID="todayLoading" style={[a.py_5xl, a.gap_md, a.align_center]}>
      <ActivityIndicator color={t.atoms.text_contrast_medium.color} />
      {slow && (
        <Text
          style={[
            a.text_md,
            a.text_center,
            a.leading_snug,
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>Still loading. The news service is slow right now.</Trans>
        </Text>
      )}
    </View>
  )
}

/**
 * Some or all of the edition didn't load. In place of "You're up to date",
 * which would hide the gap, with a retry for what is missing.
 */
export function TodayIncomplete({
  error,
  nothingLoaded = false,
  onRetry,
}: {
  /** Why one of the missing lists failed. */
  error: unknown
  /** True when no section loaded at all. */
  nothingLoaded?: boolean
  onRetry: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const slow = error instanceof DutchTimeoutError
  return (
    <View
      testID={nothingLoaded ? 'todayFailed' : 'todayIncomplete'}
      style={[a.py_2xl, a.gap_md, a.align_start, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        {nothingLoaded ? (
          <Trans>Today’s stories didn’t load</Trans>
        ) : (
          <Trans>Some of today’s stories didn’t load</Trans>
        )}
      </Text>
      <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
        {slow ? (
          <Trans>
            The news service is slow right now. Try again in a moment.
          </Trans>
        ) : (
          <Trans>Check your connection and try again.</Trans>
        )}
      </Text>
      {__DEV__ && error instanceof Error && (
        /* Developers only: what actually failed, so it can be fixed. */
        <Text
          selectable
          style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_low]}>
          {error.message}
        </Text>
      )}
      <Button
        label={l`Try again`}
        color="secondary"
        size="small"
        onPress={onRetry}>
        <ButtonText>
          <Trans>Try again</Trans>
        </ButtonText>
      </Button>
    </View>
  )
}
