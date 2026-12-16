import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {HITSLOP_10, webLinks} from '#/lib/constants'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {CircleInfo_Stroke2_Corner0_Rounded as CircleInfo} from '#/components/icons/CircleInfo'
import {TimesLarge_Stroke2_Corner0_Rounded as X} from '#/components/icons/Times'
import {InlineLinkText} from '#/components/Link'
import {usePolicyAgreement} from '#/components/PolicyUpdateBanner/agreement'
import {
  POLICY_UPDATE_BANNER_IS_ENABLED,
  POLICY_UPDATE_EFFECTIVE_DATE,
  POLICY_UPDATE_VERSION,
} from '#/components/PolicyUpdateBanner/config'
import {Text} from '#/components/Typography'
import {BRAND} from '#/config/brand'
import {device, useStorage} from '#/storage'

/**
 * Visibility and dismiss state for the policy update banner.
 *
 * Dismissal is device-scoped rather than NUX-backed: it needs to be
 * synchronous, work while logged out, and not write into
 * `app.bsky.actor.defs#bskyAppStatePref`, which the lexicon reserves for
 * bsky.app. The trade-off is that a user on both phone and web dismisses it
 * once per device. It is kept by version, so having dismissed an earlier
 * announcement does not hide this one. Someone who has agreed to this version
 * is not shown it either.
 *
 * Exported so `PostFeed` can decide whether to insert a row at all, rather
 * than rendering an empty one.
 */
export function usePolicyUpdateBannerState() {
  const [dismissedVersion, setDismissedVersion] = useStorage(device, [
    'policyUpdateBannerDismissedVersion',
  ])
  const {agreed} = usePolicyAgreement()

  return {
    visible:
      POLICY_UPDATE_BANNER_IS_ENABLED &&
      !agreed &&
      dismissedVersion !== POLICY_UPDATE_VERSION,
    close: () => setDismissedVersion(POLICY_UPDATE_VERSION),
  }
}

export function PolicyUpdateBanner() {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {visible, close} = usePolicyUpdateBannerState()
  const {needed: canAgree, agree} = usePolicyAgreement()

  if (!visible) return null

  const effectiveDate = i18n.date(POLICY_UPDATE_EFFECTIVE_DATE, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <View
      style={[
        a.px_lg,
        a.py_md,
        a.border_b,
        t.atoms.border_contrast_low,
        t.atoms.bg_contrast_25,
      ]}>
      <View style={[a.flex_row, a.align_start, a.gap_md, {paddingRight: 32}]}>
        <CircleInfo size="lg" fill={t.palette.primary_500} />

        <View style={[a.flex_1, a.gap_xs]}>
          <Text style={[a.text_sm, a.leading_snug, a.font_bold]}>
            <Trans>{BRAND.name} has a new Privacy Policy and Terms</Trans>
          </Text>
          <Text style={[a.text_sm, a.leading_snug]}>
            <Trans>
              {BRAND.name} now has its own{' '}
              <InlineLinkText
                label={l`Read the new Privacy Policy`}
                key="privacy"
                to={webLinks.privacy}
                style={[a.text_sm, a.leading_snug]}>
                Privacy Policy
              </InlineLinkText>{' '}
              and{' '}
              <InlineLinkText
                label={l`Read the new Terms`}
                key="tos"
                to={webLinks.tos}
                style={[a.text_sm, a.leading_snug]}>
                Terms
              </InlineLinkText>
              , separate from Eurosky’s. They cover new features such as
              Weather, Journeys and Podcasts, which will be available first in
              an experimental web version of {BRAND.name} at e.mu.social, and
              explain your choice of where {BRAND.name} gets its posts from.
              Both take effect on {effectiveDate}.
            </Trans>{' '}
            {canAgree ? (
              <Trans>If you agree now, they apply to you from today.</Trans>
            ) : null}
          </Text>
          {canAgree ? (
            <Button
              testID="policyUpdateBannerAgreeBtn"
              label={l`Agree to the new Privacy Policy and Terms`}
              size="small"
              color="primary"
              onPress={agree}
              style={[a.self_start, a.mt_xs]}>
              <ButtonText>
                <Trans>Agree</Trans>
              </ButtonText>
            </Button>
          ) : null}
        </View>
      </View>

      <Button
        label={l`Dismiss`}
        size="small"
        hitSlop={HITSLOP_10}
        onPress={close}
        style={[
          a.absolute,
          a.justify_center,
          a.align_center,
          {
            top: 0,
            bottom: 0,
            right: 0,
            paddingRight: a.px_md.paddingLeft,
          },
        ]}>
        <X width={20} fill={t.atoms.text_contrast_medium.color} />
      </Button>
    </View>
  )
}
