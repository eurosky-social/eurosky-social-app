import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {useAnalyticsOptIn, useSetAnalyticsOptIn} from '#/state/preferences'
import {useSession} from '#/state/session'
import {atoms as a, type TextStyleProp, useTheme} from '#/alf'
import * as Toggle from '#/components/forms/Toggle'
import {InlineLinkText} from '#/components/Link'
import {Text} from '#/components/Typography'
import {IS_WEB, POSTHOG_SESSION_REPLAY} from '#/env'

/**
 * Opt-in to identified product analytics (PostHog) for the current account.
 * Without it, usage is only counted anonymously.
 */
export function AnalyticsOptIn() {
  const t = useTheme()
  const {t: l} = useLingui()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const optedIn = useAnalyticsOptIn(did)
  const setOptIn = useSetAnalyticsOptIn()

  return (
    <View style={[a.flex_1, a.gap_sm]}>
      <Toggle.Item
        name="analytics_opt_in"
        disabled={!did}
        value={optedIn}
        onChange={value => {
          if (did) setOptIn(did, value)
        }}
        label={l`Link usage data to my account`}
        style={[a.w_full]}>
        <Toggle.LabelText style={[a.flex_1]}>
          <Trans>Link usage data to my account</Trans>
        </Toggle.LabelText>
        <Toggle.Platform />
      </Toggle.Item>

      <Text style={[a.leading_snug, t.atoms.text_contrast_high]}>
        <Trans>
          We collect anonymous usage statistics to improve the app. Turn this on
          to link them to your account so we can see how people use the app over
          time. This choice is stored on this device and only applies to this
          account.
        </Trans>
      </Text>
      <Text style={[a.leading_snug, t.atoms.text_contrast_high]}>
        <AnalyticsPolicyLinks style={[a.leading_snug]} />
      </Text>
      {IS_WEB && POSTHOG_SESSION_REPLAY && (
        <Text style={[a.leading_snug, t.atoms.text_contrast_high]}>
          <Trans>
            This includes recordings of how you move through the app. Text, what
            you type, images and videos are hidden from them.
          </Trans>
        </Text>
      )}
    </View>
  )
}

/** Points to where the analytics opt-in is described in full. */
export function AnalyticsPolicyLinks({
  style,
}: {
  style?: TextStyleProp['style']
}) {
  const {t: l} = useLingui()
  return (
    <Trans>
      Details are in our{' '}
      <InlineLinkText
        label={l`Read the Terms of Service`}
        key="tos"
        to={webLinks.tos}
        style={style}>
        Terms of Service
      </InlineLinkText>{' '}
      and{' '}
      <InlineLinkText
        label={l`Read the Privacy Policy`}
        key="privacy"
        to={webLinks.privacy}
        style={style}>
        Privacy Policy
      </InlineLinkText>
      .
    </Trans>
  )
}
