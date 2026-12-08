import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import * as persisted from '#/state/persisted'
import {useSetAnalyticsOptIn} from '#/state/preferences'
import {useSession} from '#/state/session'
import {AnalyticsPolicyLinks} from '#/screens/Settings/components/AnalyticsOptIn'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {useNuxDialogContext} from '#/components/dialogs/nuxs'
import {createIsEnabledCheck} from '#/components/dialogs/nuxs/utils'
import {Text} from '#/components/Typography'
import {IS_E2E, POSTHOG_DEBUG, POSTHOG_KEY} from '#/env'

/** Skipped when the account already opted in from settings. */
export const enabled = createIsEnabledCheck(({currentAccount}) => {
  return (
    !IS_E2E &&
    Boolean(POSTHOG_KEY || POSTHOG_DEBUG) &&
    !persisted.get('analyticsOptInDids')?.includes(currentAccount.did)
  )
})

/**
 * Asks once per account whether to link usage analytics to it. Same choice as
 * the toggle in Privacy and security settings, where it can be changed later.
 */
export function AnalyticsOptInPrompt() {
  const t = useTheme()
  const {t: l} = useLingui()
  const control = Dialog.useDialogControl()
  const {dismissActiveNux} = useNuxDialogContext()
  const {currentAccount} = useSession()
  const setOptIn = useSetAnalyticsOptIn()

  Dialog.useAutoOpen(control)

  const onAllow = () => {
    control.close(() => {
      if (currentAccount) setOptIn(currentAccount.did, true)
    })
  }

  return (
    <Dialog.Outer
      control={control}
      onClose={dismissActiveNux}
      testID="analyticsOptInPrompt"
      nativeOptions={{preventExpansion: true}}>
      <Dialog.Handle />
      <Dialog.ScrollableInner
        label={l`Link usage data to your account?`}
        style={[web({maxWidth: 440})]}>
        <View style={[a.gap_xl]}>
          <View style={[a.gap_md]}>
            <Text style={[a.text_2xl, a.font_bold]}>
              <Trans>Link usage data to your account?</Trans>
            </Text>
            <Text style={[a.text_md, a.leading_snug]}>
              <Trans>
                We collect anonymous usage statistics to improve the app. With
                your permission, we’ll link them to your account so we can see
                how people use the app over time.
              </Trans>
            </Text>
            <Text
              style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
              <AnalyticsPolicyLinks style={[a.text_sm, a.leading_snug]} />{' '}
              <Trans>
                You can change this anytime in Settings → Privacy and security.
              </Trans>
            </Text>
          </View>
          {/*
           * Equal weight on purpose: consent must be as easy to refuse as to
           * give.
           */}
          <View style={[a.gap_sm]}>
            <Button
              testID="analyticsOptInAllow"
              label={l`Link to my account`}
              size="large"
              color="secondary"
              onPress={onAllow}>
              <ButtonText>
                <Trans>Link to my account</Trans>
              </ButtonText>
            </Button>
            <Button
              testID="analyticsOptInDismiss"
              label={l`Keep anonymous`}
              size="large"
              color="secondary"
              onPress={() => control.close()}>
              <ButtonText>
                <Trans>Keep anonymous</Trans>
              </ButtonText>
            </Button>
          </View>
        </View>
        <Dialog.Close />
      </Dialog.ScrollableInner>
    </Dialog.Outer>
  )
}
