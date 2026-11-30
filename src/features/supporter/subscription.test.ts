import {getSubscriptionActions} from './subscription'

jest.mock('#/state/session', () => ({}))
jest.mock('#/config/brand', () => ({BRAND: {decorations: {}}}))

const plan = {amount: '3.00', currency: 'EUR', billingMonths: 1}

describe('getSubscriptionActions', () => {
  it('offers cancel after a failed renewal, when the period has ended', () => {
    expect(
      getSubscriptionActions({active: false, renewing: true, plan}),
    ).toEqual({canCancel: true, canSubscribe: true})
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
