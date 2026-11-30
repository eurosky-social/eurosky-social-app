import {useEffect, useState} from 'react'
import {useLingui} from '@lingui/react/macro'
import {useQueryClient} from '@tanstack/react-query'

import {useSession} from '#/state/session'
import * as Toast from '#/components/Toast'
import {BRAND} from '#/config/brand'
import {clearCheckoutReturn, isCheckoutReturn} from './checkoutReturn'
import {
  failedCheckoutStatus,
  useSupporterSubscriptionQuery,
} from './subscription'
import {createSupporterQueryKey} from './useSupporter'

const appName = BRAND.name
const WAIT_LIMIT = 60_000

/**
 * The subscription status, polled after Mollie redirects back from checkout
 * until the payment is applied or the checkout ended without one.
 */
export function useCheckoutReturn() {
  const {t: l} = useLingui()
  const queryClient = useQueryClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const [awaitingActivation, setAwaitingActivation] = useState(isCheckoutReturn)
  /** Set once a payment this page waited for has been applied. */
  const [activated, setActivated] = useState(false)
  const subscription = useSupporterSubscriptionQuery({
    pollUntilActive: awaitingActivation,
  })
  const status = subscription.data
  const failed = failedCheckoutStatus(status)
  const checkoutStatus = status?.checkout?.status

  useEffect(() => {
    if (!awaitingActivation) return
    function stop(message: string) {
      clearCheckoutReturn()
      setAwaitingActivation(false)
      Toast.show(message)
    }
    if (status?.active) {
      setActivated(true)
      stop(l`Thank you for supporting ${appName}!`)
      return
    }
    if (failed) {
      stop(
        failed === 'canceled'
          ? l`Payment canceled.`
          : failed === 'expired'
            ? l`Checkout expired. Try again.`
            : l`Payment failed. Try again.`,
      )
      return
    }
    const timeout = setTimeout(() => {
      stop(
        checkoutStatus === 'open'
          ? l`Payment not completed.`
          : l`Payment is still processing. Check again shortly.`,
      )
    }, WAIT_LIMIT)
    return () => clearTimeout(timeout)
  }, [awaitingActivation, checkoutStatus, failed, l, status?.active])

  /*
   * Refresh the viewer's own mark once, when a payment this page waited for
   * is applied - not on every visit while the subscription is active.
   */
  useEffect(() => {
    if (!activated || !did) return
    const queryKey = createSupporterQueryKey(did)
    void queryClient.invalidateQueries({queryKey})
    // Constellation needs a moment to index the new list item.
    const timers = [8_000, 30_000].map(delay =>
      setTimeout(() => void queryClient.invalidateQueries({queryKey}), delay),
    )
    return () => timers.forEach(clearTimeout)
  }, [activated, did, queryClient])

  return {
    subscription,
    awaitingActivation,
    /** Wait for a payment that is already being applied. */
    awaitActivation: () => {
      setAwaitingActivation(true)
      void subscription.refetch()
    },
  }
}
