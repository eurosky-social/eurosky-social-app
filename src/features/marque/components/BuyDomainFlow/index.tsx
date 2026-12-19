import {useEffect, useRef, useState} from 'react'
import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {getDefaultCountry} from '#/lib/international-telephone-codes'
import {useSession} from '#/state/session'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import {ArrowLeft_Stroke2_Corner0_Rounded as ArrowLeftIcon} from '#/components/icons/Arrow'
import * as toast from '#/components/Toast'
import {IS_WEB} from '#/env'
import {useGeolocation} from '#/geolocation'
import {type ContactForm, emptyContactForm, toRegistrant} from '../../contact'
import {
  clearPendingCheckout,
  getPendingCheckout,
  type PendingCheckout,
  setPendingCheckout,
} from '../../pendingCheckout'
import {ContactStep} from './ContactStep'
import {DoneStep} from './DoneStep'
import {OrderStep} from './OrderStep'
import {ReviewStep} from './ReviewStep'
import {type DomainSelection, SearchStep} from './SearchStep'

/** The steps the user fills in, in order. The rest happen after payment. */
const FORM_STEPS = ['search', 'contact', 'review'] as const

type Step = (typeof FORM_STEPS)[number] | 'order' | 'done'

/**
 * Buying a domain through Marque and setting it as the account's handle:
 * search, registrant details, review, hosted payment, then the handle.
 *
 * Renders the whole inside of a dialog, header included, so it can relabel the
 * back button and title as the user moves through the steps.
 */
export function BuyDomainFlow({
  onExit,
}: {
  /** Leaves the flow from its first step, back to where it was opened from. */
  onExit: () => void
}) {
  const {t: l} = useLingui()
  const control = Dialog.useDialogContext()
  const openLink = useOpenLink()
  const {currentAccount} = useSession()
  const location = useGeolocation()

  // A purchase the user left to pay for, or to approve a permission.
  const [checkout, setCheckout] = useState<PendingCheckout | null>(
    getPendingCheckout,
  )
  const [step, setStep] = useState<Step>(checkout ? 'order' : 'search')
  const [search, setSearch] = useState('')
  const [selection, setSelection] = useState<DomainSelection | null>(null)
  const [contact, setContact] = useState<ContactForm>(() =>
    emptyContactForm({
      country: getDefaultCountry(location),
      email: currentAccount?.email,
    }),
  )
  const [registeredDomain, setRegisteredDomain] = useState<string>()

  /*
   * The stored purchase outlives the dialog so that a trip to the server for
   * the handle permission lands back on the last step. Once the user closes
   * the dialog there instead, the purchase is finished as far as this flow
   * goes. A full-page redirect never runs this cleanup, which is the point.
   */
  const stepRef = useRef(step)
  useEffect(() => {
    stepRef.current = step
  }, [step])
  useEffect(() => {
    return () => {
      if (stepRef.current === 'done') clearPendingCheckout()
    }
  }, [])

  const startOver = () => {
    clearPendingCheckout()
    setCheckout(null)
    setSelection(null)
    setStep('search')
  }

  const onCheckout = (order: {orderId: string; checkoutUrl: string}) => {
    const pending = {...order, domain: selection?.domain}
    setCheckout(pending)
    setStep('order')
    if (IS_WEB) {
      setPendingCheckout(pending)
      // Same tab: a new one opened after the async call would be blocked.
      window.location.assign(order.checkoutUrl)
    } else {
      void openLink(order.checkoutUrl)
    }
  }

  const formStepIndex = FORM_STEPS.findIndex(s => s === step)
  const onBack =
    step === 'search'
      ? onExit
      : formStepIndex > 0
        ? () => setStep(FORM_STEPS[formStepIndex - 1])
        : () => control.close()
  const isLeaving = formStepIndex < 0

  return (
    <Dialog.ScrollableInner
      label={l`Buy a domain`}
      header={
        <Dialog.Header
          renderLeft={() => (
            <Button
              label={isLeaving ? l`Close` : l`Back`}
              onPress={onBack}
              size="small"
              color="primary"
              variant="ghost"
              style={[a.rounded_full]}>
              {!isLeaving && <ButtonIcon icon={ArrowLeftIcon} />}
              <ButtonText style={[a.text_md]}>
                {isLeaving ? <Trans>Close</Trans> : <Trans>Back</Trans>}
              </ButtonText>
            </Button>
          )}>
          <Dialog.HeaderText>
            <Trans>Buy a domain</Trans>
          </Dialog.HeaderText>
        </Dialog.Header>
      }
      contentContainerStyle={[a.pt_0, a.px_0]}>
      <View style={[a.flex_1, a.gap_xl, a.pt_lg, a.px_xl]}>
        {formStepIndex >= 0 && <StepIndicator current={formStepIndex} />}

        {step === 'search' && (
          <SearchStep
            search={search}
            onChangeSearch={setSearch}
            selection={selection}
            onSelect={setSelection}
            onContinue={() => setStep('contact')}
          />
        )}
        {step === 'contact' && selection && (
          <ContactStep
            domain={selection.domain}
            form={contact}
            onChange={setContact}
            onContinue={() => setStep('review')}
          />
        )}
        {step === 'review' && selection && (
          <ReviewStep
            selection={selection}
            registrant={toRegistrant(contact)}
            onCheckout={onCheckout}
          />
        )}
        {step === 'order' && checkout && (
          <OrderStep
            checkout={checkout}
            onRegistered={domain => {
              setRegisteredDomain(domain)
              setStep('done')
            }}
            onStartOver={startOver}
          />
        )}
        {step === 'done' && registeredDomain && (
          <DoneStep
            domain={registeredDomain}
            onHandleSet={handle => {
              control.close(() => {
                toast.show(l`Your handle is now @${handle}`)
              })
            }}
            onSkip={() => control.close()}
          />
        )}
      </View>
    </Dialog.ScrollableInner>
  )
}

/** Whether the user left a domain purchase unfinished. Web only. */
export function hasPendingDomainCheckout() {
  return getPendingCheckout() !== null
}

function StepIndicator({current}: {current: number}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const total = FORM_STEPS.length
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={l`Step ${current + 1} of ${total}`}
      accessibilityHint=""
      style={[a.flex_row, a.gap_xs]}>
      {FORM_STEPS.map((step, index) => (
        <View
          key={step}
          style={[
            a.flex_1,
            a.rounded_full,
            {
              height: 4,
              backgroundColor:
                index <= current
                  ? t.palette.primary_500
                  : t.palette.contrast_100,
            },
          ]}
        />
      ))}
    </View>
  )
}
