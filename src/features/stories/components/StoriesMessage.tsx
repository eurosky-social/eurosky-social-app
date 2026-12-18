import {ActivityIndicator, View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {DutchTimeoutError} from '#/features/news/dutch/errors'
import {isNewsAccessError} from '../errors'

/**
 * Why stories could not be shown: the news service refused the reader's
 * account server (403), took too long to answer, or something else went
 * wrong, with a retry.
 */
export function StoriesError({
  error,
  onRetry,
}: {
  error: unknown
  onRetry?: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const refused = isNewsAccessError(error)
  const slow = error instanceof DutchTimeoutError
  return (
    <View
      testID={
        refused ? 'storiesAccessError' : slow ? 'storiesSlow' : 'storiesError'
      }
      style={[a.py_2xl, a.gap_md, a.align_start, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        {refused ? (
          <Trans>News isn’t available for your account’s server yet</Trans>
        ) : slow ? (
          <Trans>The news service is slow right now</Trans>
        ) : (
          <Trans>Stories couldn’t be loaded</Trans>
        )}
      </Text>
      <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
        {refused ? (
          <Trans>
            The news service only answers accounts on the servers it accepts so
            far. Yours isn’t one of them yet.
          </Trans>
        ) : slow ? (
          <Trans>
            Stories are taking longer than usual to arrive. Try again in a
            moment.
          </Trans>
        ) : (
          <Trans>Check your connection and try again.</Trans>
        )}
      </Text>
      {__DEV__ && !refused && error instanceof Error && (
        /* Developers only: what actually failed, so it can be fixed. */
        <Text
          selectable
          style={[a.text_xs, a.leading_snug, t.atoms.text_contrast_low]}>
          {error.message}
        </Text>
      )}
      {!refused && onRetry && (
        <Button
          label={l`Try again`}
          color="secondary"
          size="small"
          onPress={onRetry}>
          <ButtonText>
            <Trans>Try again</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}

/**
 * Stories on their way, saying so once they have taken a while, so a slow
 * news service reads as slow rather than stuck.
 */
export function StoriesLoading({slow = false}: {slow?: boolean}) {
  const t = useTheme()
  return (
    <View testID="storiesLoading" style={[a.py_2xl, a.gap_md, a.align_center]}>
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
 * Some of a page's stories arrived and some didn't: in place of "you're all
 * caught up", which would hide the gap, with a retry for the rest.
 */
export function StoriesIncomplete({
  error,
  onRetry,
}: {
  /** Why one of the missing lists failed. */
  error: unknown
  onRetry: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const slow = error instanceof DutchTimeoutError
  return (
    <View
      testID="storiesIncomplete"
      style={[a.py_2xl, a.gap_md, a.align_start, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        <Trans>Some stories didn’t load</Trans>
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

/** The end of an endless list: nothing more to load. */
export function StoriesCaughtUp() {
  const t = useTheme()
  return (
    <View testID="storiesCaughtUp" style={[a.py_2xl, a.align_center]}>
      <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
        <Trans>You’re all caught up</Trans>
      </Text>
    </View>
  )
}

/** Nothing to show: the service has no current stories. */
export function StoriesEmpty() {
  const t = useTheme()
  return (
    <View testID="storiesEmpty" style={[a.py_2xl]}>
      <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
        <Trans>There are no stories to show right now.</Trans>
      </Text>
    </View>
  )
}
