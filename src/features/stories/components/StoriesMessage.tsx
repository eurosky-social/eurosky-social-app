import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Text} from '#/components/Typography'
import {isNewsAccessError} from '../errors'

/**
 * Why stories could not be shown: the news service refused the reader's
 * account server (403), or something else went wrong, with a retry.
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
  return (
    <View
      testID={refused ? 'storiesAccessError' : 'storiesError'}
      style={[a.py_2xl, a.gap_md, a.align_start, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        {refused ? (
          <Trans>News isn’t available for your account’s server yet</Trans>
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
