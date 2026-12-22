import {useEffect} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {cleanError} from '#/lib/strings/errors'
import {atoms as a, useTheme} from '#/alf'
import {Admonition} from '#/components/Admonition'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {SquareArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/SquareArrowTopRight'
import {Text} from '#/components/Typography'
import {type PendingCheckout} from '../../pendingCheckout'
import {
  useMarqueOrderQuery,
  usePublishMarqueDomainMutation,
} from '../../queries'
import {ProgressSteps} from '../ProgressSteps'

/**
 * Follows a paid-for order through registration, then records the new domain
 * on the user's account so Marque starts serving it.
 */
export function OrderStep({
  checkout,
  onRegistered,
  onStartOver,
}: {
  checkout: PendingCheckout
  onRegistered: (domain: string) => void
  /** Abandons this order and returns to the search. */
  onStartOver: () => void
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const openLink = useOpenLink()
  const {data: order, error: orderError} = useMarqueOrderQuery({
    orderId: checkout.orderId,
  })
  const {
    mutate: publish,
    isIdle: isPublishIdle,
    error: publishError,
    reset: resetPublish,
  } = usePublishMarqueDomainMutation()

  // This flow only ever orders one domain at a time.
  const item = checkout.domain
    ? order?.items.find(i => i.domain === checkout.domain)
    : order?.items[0]
  const domain = item?.domain ?? checkout.domain
  const checkoutUrl = order?.checkoutUrl ?? checkout.checkoutUrl
  const isAwaitingPayment = !order || order.status === 'awaitingPayment'
  const isRegistered =
    order?.status === 'provisioned' && item?.status === 'active'
  /*
   * An order can finish provisioning with one of its domains failed, so the
   * item has the last word.
   */
  const hasFailed =
    order?.status === 'failed' ||
    item?.status === 'failed' ||
    (order?.status === 'provisioned' && !isRegistered)

  useEffect(() => {
    if (isRegistered && item && isPublishIdle) {
      publish(item, {onSuccess: () => onRegistered(item.domain)})
    }
  }, [isRegistered, item, isPublishIdle, publish, onRegistered])

  if (hasFailed) {
    return (
      <View style={[a.gap_lg]}>
        <Text style={[a.text_2xl, a.font_bold, a.leading_tight]}>
          <Trans>The order didn’t go through</Trans>
        </Text>
        <Admonition type="error">
          {order?.error ?? item?.error ?? (
            <Trans>
              The domain could not be registered. If you were charged, contact
              Marque about the payment.
            </Trans>
          )}
        </Admonition>
        <Button
          label={l`Search again`}
          color="primary"
          size="large"
          onPress={onStartOver}>
          <ButtonText>
            <Trans>Search again</Trans>
          </ButtonText>
        </Button>
      </View>
    )
  }

  return (
    <View style={[a.gap_lg]}>
      <View style={[a.gap_xs]}>
        <Text style={[a.text_2xl, a.font_bold, a.leading_tight]}>
          {isAwaitingPayment ? (
            <Trans>Waiting for your payment</Trans>
          ) : domain ? (
            <Trans>Registering {domain}</Trans>
          ) : (
            <Trans>Registering your domain</Trans>
          )}
        </Text>
        <Text style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}>
          {isAwaitingPayment ? (
            <Trans>
              Finish paying on the payment page. This screen updates on its own.
            </Trans>
          ) : (
            <Trans>This can take a minute. You can leave this open.</Trans>
          )}
        </Text>
      </View>

      <ProgressSteps
        active={isAwaitingPayment ? 0 : isRegistered ? 2 : 1}
        steps={[
          {label: l`Payment`},
          {label: l`Registering the domain`},
          {label: l`Adding it to your account`},
        ]}
      />

      {publishError ? (
        <>
          <Admonition type="error">
            <Trans>
              Your domain is registered, but we couldn’t add it to your account.
            </Trans>
          </Admonition>
          <Button
            label={l`Try again`}
            color="primary"
            size="large"
            // Back to idle, which lets the effect above publish again.
            onPress={resetPublish}>
            <ButtonText>
              <Trans>Try again</Trans>
            </ButtonText>
          </Button>
        </>
      ) : (
        orderError && (
          <Admonition type="warning">{cleanError(orderError)}</Admonition>
        )
      )}

      {isAwaitingPayment && (
        <View style={[a.gap_sm]}>
          {checkoutUrl && (
            <Button
              label={l`Open the payment page`}
              color="primary"
              size="large"
              onPress={() => void openLink(checkoutUrl)}>
              <ButtonText>
                <Trans>Open payment page</Trans>
              </ButtonText>
              <ButtonIcon icon={ExternalIcon} />
            </Button>
          )}
          <Button
            label={l`Cancel this order`}
            color="secondary"
            size="large"
            onPress={onStartOver}>
            <ButtonText>
              <Trans>Cancel order</Trans>
            </ButtonText>
          </Button>
        </View>
      )}
    </View>
  )
}
