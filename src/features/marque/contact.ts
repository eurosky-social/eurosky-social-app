/**
 * The registrant details a registry needs to put a domain in someone's name,
 * as the contact form holds them and as Marque's checkout wants them.
 */
import {
  type CountryCode,
  INTERNATIONAL_TELEPHONE_CODES,
} from '#/lib/international-telephone-codes'
import {type DomainRequirement, type Registrant} from './api/partner'

export type ContactForm = {
  firstName: string
  lastName: string
  email: string
  /** Country whose dialing code prefixes `phone`. */
  phoneCountry: CountryCode
  phone: string
  street: string
  city: string
  zipcode: string
  country: CountryCode
  state: string
  nationalId: string
  companyRegistrationNumber: string
  taxId: string
}

export type ContactField = keyof ContactForm

/** Registries in these countries reject an address without a state. */
const STATE_REQUIRED_COUNTRIES = new Set<string>([
  'AU',
  'BR',
  'CA',
  'GB',
  'IE',
  'IT',
  'JP',
  'MX',
  'US',
])

export function emptyContactForm({
  country,
  email = '',
}: {
  country: CountryCode
  email?: string
}): ContactForm {
  return {
    firstName: '',
    lastName: '',
    email,
    phoneCountry: country,
    phone: '',
    street: '',
    city: '',
    zipcode: '',
    country,
    state: '',
    nationalId: '',
    companyRegistrationNumber: '',
    taxId: '',
  }
}

export function isStateRequired(country: string) {
  return STATE_REQUIRED_COUNTRIES.has(country)
}

/**
 * The fields that must be filled in for this domain. `requirements` adds what
 * the domain's registry asks for on top of the standard contact details.
 */
export function requiredContactFields(
  form: ContactForm,
  requirements?: DomainRequirement | null,
): ContactField[] {
  const fields: ContactField[] = [
    'firstName',
    'lastName',
    'email',
    'phone',
    'street',
    'city',
    'zipcode',
  ]
  if (isStateRequired(form.country)) fields.push('state')
  if (requirements?.passportNumberRequired) fields.push('nationalId')
  if (requirements?.companyRegistrationNumberRequired) {
    fields.push('companyRegistrationNumber')
  }
  if (requirements?.taxNumberRequired) fields.push('taxId')
  return fields
}

/** Required fields that are still empty, or hold an obviously wrong value. */
export function invalidContactFields(
  form: ContactForm,
  requirements?: DomainRequirement | null,
): ContactField[] {
  return requiredContactFields(form, requirements).filter(field => {
    const value = form[field].trim()
    if (field === 'email') return !/^\S+@\S+\.\S+$/.test(value)
    if (field === 'phone') return value.replace(/\D/g, '').length < 4
    return !value
  })
}

export function toRegistrant(form: ContactForm): Registrant {
  const optional = (value: string) => value.trim() || undefined
  const nationalId = optional(form.nationalId)
  return {
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    email: form.email.trim(),
    phoneCountryCode: INTERNATIONAL_TELEPHONE_CODES[form.phoneCountry].code,
    phoneSubscriber: form.phone.replace(/\D/g, ''),
    street: form.street.trim(),
    city: form.city.trim(),
    zipcode: form.zipcode.trim(),
    country: form.country,
    state: optional(form.state),
    /*
     * The form asks for one national document. Which of these two fields a
     * registry reads depends on the registry, so the value goes in both.
     */
    passportNumber: nationalId,
    socialSecurityNumber: nationalId,
    companyRegistrationNumber: optional(form.companyRegistrationNumber),
    taxIdValue: optional(form.taxId),
  }
}
