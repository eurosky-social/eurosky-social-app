import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {useNewsSurfaces} from '#/components/news/section'
import {Text} from '#/components/Typography'

/**
 * Above an edition that could not be refreshed: the reader still has the
 * last one that loaded, and is told how old it is, with a retry.
 */
export function TodayStale({
  updatedAt,
  now,
  onRetry,
}: {
  /** When the edition shown last loaded. */
  updatedAt?: number
  now: Date
  onRetry: () => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const surfaces = useNewsSurfaces()
  const loaded = updatedAt === undefined ? undefined : new Date(updatedAt)
  const when = !loaded
    ? undefined
    : loaded.toDateString() === now.toDateString()
      ? i18n.date(loaded, {hour: 'numeric', minute: '2-digit'})
      : i18n.date(loaded, {weekday: 'long', hour: 'numeric', minute: '2-digit'})
  return (
    <View
      testID="todayStale"
      style={[
        a.flex_row,
        a.flex_wrap,
        a.align_center,
        a.justify_between,
        a.gap_md,
        a.p_lg,
        {borderRadius: 16, backgroundColor: surfaces.card},
      ]}>
      <View style={[a.flex_1, a.gap_2xs, {minWidth: 220}]}>
        <Text style={[a.text_md, a.font_bold, t.atoms.text]}>
          <Trans>Today couldn’t be refreshed</Trans>
        </Text>
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {when ? (
            <Trans>You’re seeing the stories as they were at {when}.</Trans>
          ) : (
            <Trans>You’re seeing the last stories that loaded.</Trans>
          )}
        </Text>
      </View>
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
