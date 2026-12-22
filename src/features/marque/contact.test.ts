import {describe, expect, it} from '@jest/globals'

import {emptyContactForm, invalidContactFields, toRegistrant} from './contact'

const filled = {
  ...emptyContactForm({country: 'DE'}),
  firstName: ' Alice ',
  lastName: 'Example',
  email: 'alice@example.com',
  phone: '030 1234-567',
  street: 'Musterstr. 1',
  city: 'Berlin',
  zipcode: '10115',
}

const requirements = {
  domain: 'alice.it',
  passportNumberRequired: true,
  companyRegistrationNumberRequired: false,
  taxNumberRequired: false,
  additionalData: [],
  customerAdditionalData: [],
}

describe('invalidContactFields', () => {
  it('flags every standard field of an empty form', () => {
    expect(invalidContactFields(emptyContactForm({country: 'DE'}))).toEqual([
      'firstName',
      'lastName',
      'email',
      'phone',
      'street',
      'city',
      'zipcode',
    ])
  })

  it('accepts a complete form', () => {
    expect(invalidContactFields(filled)).toEqual([])
  })

  it('checks the shape of the email and phone number', () => {
    expect(
      invalidContactFields({...filled, email: 'alice', phone: '12'}),
    ).toEqual(['email', 'phone'])
  })

  it('requires a state only where registries need one', () => {
    expect(invalidContactFields({...filled, country: 'US'})).toEqual(['state'])
  })

  it('requires what the registry of the domain asks for', () => {
    expect(invalidContactFields(filled, requirements)).toEqual(['nationalId'])
  })
})

describe('toRegistrant', () => {
  it('maps the form onto the checkout registrant', () => {
    expect(toRegistrant({...filled, phoneCountry: 'DE'})).toEqual({
      firstName: 'Alice',
      lastName: 'Example',
      email: 'alice@example.com',
      phoneCountryCode: '+49',
      phoneSubscriber: '0301234567',
      street: 'Musterstr. 1',
      city: 'Berlin',
      zipcode: '10115',
      country: 'DE',
      state: undefined,
      passportNumber: undefined,
      socialSecurityNumber: undefined,
      companyRegistrationNumber: undefined,
      taxIdValue: undefined,
    })
  })
})
