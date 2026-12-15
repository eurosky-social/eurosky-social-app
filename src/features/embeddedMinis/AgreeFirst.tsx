import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {webLinks} from '#/lib/constants'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {InlineLinkText} from '#/components/Link'
import {POLICY_UPDATE_EFFECTIVE_DATE} from '#/components/PolicyUpdateBanner/config'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'

/**
 * Shown in place of Weather or Journeys until the person has agreed to the
 * new Privacy Policy and Terms, the first to cover the two, here or in the
 * banner in the feed. It goes away by itself once they apply to everyone
 * (`#/components/PolicyUpdateBanner/agreement`).
 */
export function AgreeFirst({
  name,
  onAgree,
}: {
  /** The name of the mini that is waiting. */
  name: string
  onAgree: () => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const effectiveDate = i18n.date(POLICY_UPDATE_EFFECTIVE_DATE, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <View
      testID="miniAgreeFirst"
      style={[a.w_full, a.px_xl, a.py_2xl, a.align_center]}>
      <View style={[a.w_full, a.gap_md, {maxWidth: 400}]}>
        <Text style={[a.text_lg, a.leading_snug, a.font_bold]}>
          <Trans>Before you open {name}</Trans>
        </Text>
        <Text style={[a.text_md, a.leading_snug]}>
          <Trans>
            {BRAND.name} has a new Privacy Policy and Terms, and the policy
            covers Weather and Journeys. Your searches go to public weather and
            transport services, without anything that says who you are.
          </Trans>
        </Text>
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          <Trans>
            Both take effect for everyone on {effectiveDate}. If you agree now,
            they apply to you from today.
          </Trans>
        </Text>
        <Text style={[a.text_md, a.leading_snug]}>
          <Trans>
            Read the{' '}
            <InlineLinkText
              label={l`Read the new Privacy Policy`}
              key="privacy"
              to={webLinks.privacy}
              style={[a.text_md, a.leading_snug]}>
              Privacy Policy
            </InlineLinkText>{' '}
            and the{' '}
            <InlineLinkText
              label={l`Read the new Terms`}
              key="tos"
              to={webLinks.tos}
              style={[a.text_md, a.leading_snug]}>
              Terms
            </InlineLinkText>
            .
          </Trans>
        </Text>
        <Button
          testID="miniAgreeFirstBtn"
          label={l`Agree to the new Privacy Policy and Terms, and open ${name}`}
          size="large"
          color="primary"
          onPress={onAgree}
          style={[a.mt_xs]}>
          <ButtonText>
            <Trans>Agree and open</Trans>
          </ButtonText>
        </Button>
      </View>
    </View>
  )
}
