import {checkoutPollInterval, getSubscriptionActions} from './subscription'

jest.mock('#/state/session', () => ({}))
jest.mock('#/config/brand', () => ({BRAND: {decorations: {}}}))

const plan = {amount: '3.00', currency: 'EUR', billingMonths: 1}

describe('getSubscriptionActions', () => {
  it('offers cancel after a failed renewal, when the period has ended', () => {
    expect(
      getSubscriptionActions({
        active: false,
        renewing: true,
        plan,
        renewal: {status: 'failed'},
      }),
    ).toEqual({canCancel: true, canSubscribe: true})
  })

  it('does not offer paying again while a renewal is being processed', () => {
    for (const renewal of [{status: 'pending'} as const, undefined]) {
      expect(
        getSubscriptionActions({active: false, renewing: true, plan, renewal}),
      ).toEqual({canCancel: true, canSubscribe: false})
    }
  })

  it('offers cancel while a paid period renews', () => {
    expect(
      getSubscriptionActions({active: true, renewing: true, plan}),
    ).toEqual({canCancel: true, canSubscribe: false})
  })

  it('offers nothing once canceled during a paid period', () => {
    expect(
      getSubscriptionActions({active: true, renewing: false, plan}),
    ).toEqual({canCancel: false, canSubscribe: false})
  })

  it('offers only subscribing without a subscription', () => {
    expect(
      getSubscriptionActions({active: false, renewing: false, plan}),
    ).toEqual({canCancel: false, canSubscribe: true})
    expect(getSubscriptionActions(undefined)).toEqual({
      canCancel: false,
      canSubscribe: true,
    })
  })
})

describe('checkoutPollInterval', () => {
  it('stops polling once the checkout ended without a payment', () => {
    for (const status of ['canceled', 'expired', 'failed'] as const) {
      expect(
        checkoutPollInterval(
          {active: false, renewing: false, plan, checkout: {status}},
          true,
        ),
      ).toBe(false)
    }
  })

  it('polls while the payment is open or processing', () => {
    expect(
      checkoutPollInterval(
        {active: false, renewing: false, plan, checkout: {status: 'open'}},
        true,
      ),
    ).toBe(2_000)
    expect(checkoutPollInterval(undefined, true)).toBe(2_000)
  })

  it('stops once active, and never polls unless asked', () => {
    expect(
      checkoutPollInterval({active: true, renewing: true, plan}, true),
    ).toBe(false)
    expect(checkoutPollInterval(undefined, false)).toBe(false)
  })
})
