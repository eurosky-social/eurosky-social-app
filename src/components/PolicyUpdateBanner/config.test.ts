import {
  needsPolicyAgreement,
  POLICY_UPDATE_EFFECTIVE_DATE,
  POLICY_UPDATE_VERSION,
} from './config'

const BEFORE = new Date(+POLICY_UPDATE_EFFECTIVE_DATE - 1)
const at = '2026-12-16T12:00:00.000Z'

describe('needsPolicyAgreement', () => {
  it('asks someone who has not agreed, until the policy takes effect', () => {
    expect(needsPolicyAgreement(undefined, BEFORE)).toBe(true)
    expect(needsPolicyAgreement(undefined, POLICY_UPDATE_EFFECTIVE_DATE)).toBe(
      false,
    )
  })

  it('does not ask again once they have agreed to this version', () => {
    const agreed = {version: POLICY_UPDATE_VERSION, at}
    expect(needsPolicyAgreement(agreed, BEFORE)).toBe(false)
  })

  it('asks again when they agreed to another version', () => {
    expect(needsPolicyAgreement({version: '1.1', at}, BEFORE)).toBe(true)
  })

  it('takes effect on 16 January 2027 in local time', () => {
    const d = POLICY_UPDATE_EFFECTIVE_DATE
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([2027, 0, 16])
  })
})
