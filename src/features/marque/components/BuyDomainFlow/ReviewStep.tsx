import {useState} from 'react'
import {View} from 'react-native'
import {plural} from '@lingui/core/macro'
import {Trans, useLingui} from '@lingui/react/macro'

import {cleanError} from '#/lib/strings/errors'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {Divider} from '#/components/Divider'
import * as SegmentedControl from '#/components/forms/SegmentedControl'
import {InlineLinkText} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {Text} from '#/components/Typography'
import {type PaymentMethod, type Registrant} from '../../api/partner'
import {useCreateMarqueCheckoutMutation} from '../../queries'
import {useFormatPrice} from '../util'
import {type DomainSelection} from './SearchStep'

/** Domains are sold a year at a time here; longer terms are set in Marque. */
const YEARS = 1

export function ReviewStep({
  selection,
  registrant,
  onCheckout,
}: {
  selection: DomainSelection
  registrant: Registrant
  onCheckout: (order: {orderId: string; checkoutUrl: string}) => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const formatPrice = useFormatPrice()
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('stripe')
  const {
    mutate: createCheckout,
    isPending,
    error,
  } = useCreateMarqueCheckoutMutation()
  const {domain, price, renewPrice} = selection

  const onSubmit = () => {
    createCheckout(
      {
        items: [{domain, years: YEARS, whoisPrivacy: true}],
        registrant,
        paymentMethod,
      },
      {onSuccess: onCheckout},
    )
  }

  return (
    <View style={[a.gap_lg]}>
      <Text style={[a.text_2xl, a.font_bold, a.leading_tight]}>
        <Trans>Review your order</Trans>
      </Text>

      <View
        style={[
          a.gap_md,
          a.p_lg,
          a.rounded_md,
          a.border,
          t.atoms.bg_contrast_25,
          t.atoms.border_contrast_low,
        ]}>
        <SummaryRow label={l`Domain`} value={domain} />
        <SummaryRow
          label={l`Registration`}
          value={plural(YEARS, {one: '# year', other: '# years'})}
        />
        <SummaryRow
          label={l`Registered to`}
          value={`${registrant.firstName} ${registrant.lastName}`}
        />
        <SummaryRow label={l`WHOIS privacy`} value={l`Included`} />
        {price != null && (
          <>
            <Divider />
            <View style={[a.flex_row, a.justify_between, a.gap_md]}>
              <View style={[a.flex_1, a.gap_2xs]}>
                <Text style={[a.text_md, a.font_semi_bold]}>
                  <Trans>Total</Trans>
                </Text>
                <Text
                  style={[
                    a.text_sm,
                    a.leading_snug,
                    t.atoms.text_contrast_medium,
                  ]}>
                  {renewPrice != null ? (
                    <Trans>
                      Before tax. Renewing costs {formatPrice(renewPrice)} a
                      year.
                    </Trans>
                  ) : (
                    <Trans>Before tax.</Trans>
                  )}
                </Text>
              </View>
              <Text style={[a.text_xl, a.font_bold]}>
                {formatPrice(price * YEARS)}
              </Text>
            </View>
          </>
        )}
      </View>

      <View style={[a.gap_sm]}>
        <Text style={[a.text_sm, a.font_medium, t.atoms.text_contrast_medium]}>
          <Trans>Pay with</Trans>
        </Text>
        <SegmentedControl.Root
          type="radio"
          label={l`Payment method`}
          value={paymentMethod}
          onChange={setPaymentMethod}>
          <SegmentedControl.Item value="stripe" label={l`Card`}>
            <SegmentedControl.ItemText>
              <Trans context="Payment method">Card</Trans>
            </SegmentedControl.ItemText>
          </SegmentedControl.Item>
          <SegmentedControl.Item value="paypal" label="PayPal">
            <SegmentedControl.ItemText>PayPal</SegmentedControl.ItemText>
          </SegmentedControl.Item>
          <SegmentedControl.Item value="nowpayments" label={l`Crypto`}>
            <SegmentedControl.ItemText>
              <Trans context="Payment method">Crypto</Trans>
            </SegmentedControl.ItemText>
          </SegmentedControl.Item>
        </SegmentedControl.Root>
      </View>

      {error && <Admonition type="error">{cleanError(error)}</Admonition>}

      <Button
        label={l`Continue to payment`}
        color="primary"
        size="large"
        disabled={isPending}
        onPress={onSubmit}>
        <ButtonText>
          <Trans>Continue to payment</Trans>
        </ButtonText>
        {isPending && <ButtonIcon icon={Loader} />}
      </Button>

      <Text
        style={[
          a.text_xs,
          a.text_center,
          a.leading_snug,
          t.atoms.text_contrast_low,
        ]}>
        <Trans>
          You’ll pay on a secure page hosted by Marque’s payment provider. By
          continuing you agree to Marque’s{' '}
          <InlineLinkText
            label={l`Marque’s Terms of Service`}
            to="https://marque.at/terms"
            style={[a.text_xs]}>
            Terms of Service
          </InlineLinkText>{' '}
          and{' '}
          <InlineLinkText
            label={l`Marque’s Privacy Policy`}
            to="https://marque.at/privacy"
            style={[a.text_xs]}>
            Privacy Policy
          </InlineLinkText>
          .
        </Trans>
      </Text>
    </View>
  )
}

function SummaryRow({label, value}: {label: string; value: string}) {
  const t = useTheme()
  return (
    <View style={[a.flex_row, a.justify_between, a.gap_md]}>
      <Text style={[a.text_md, t.atoms.text_contrast_medium]}>{label}</Text>
      <Text
        emoji
        numberOfLines={1}
        style={[a.flex_shrink, a.text_md, a.font_medium, a.text_right]}>
        {value}
      </Text>
    </View>
  )
}
