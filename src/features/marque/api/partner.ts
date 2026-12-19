/**
 * Marque Partner API (docs.marque.at/partner). Every call goes to the user's
 * own PDS, which checks the session and proxies it to the Marque registrar.
 * Marque takes the buyer's identity from that proxied call, so no input ever
 * carries a DID.
 */
import {type Client, type Service} from '@atproto/lex'

import {
  checkAvailability as checkAvailabilitySchema,
  createCheckout as createCheckoutSchema,
  getOrder as getOrderSchema,
  getRequirements as getRequirementsSchema,
  listPricing as listPricingSchema,
} from './schemas'

const MARQUE_REGISTRAR: Service = 'did:web:marque.at#marque_registrar'

const proxyToMarque = {service: MARQUE_REGISTRAR} as const

export type TldPricing = {
  tld: string
  registerPrice: number
  renewPrice: number
  transferPrice: number
  popular?: boolean
  transferAddsYear?: boolean
  whoisPrivacyAllowed?: boolean
  minPeriod?: number
  maxPeriod?: number
}

export type AvailabilityResult = {
  domain: string
  available?: boolean
  status?: string
  price?: number
  renewPrice?: number
  transferPrice?: number
  premiumPrice?: number
  isPremium?: boolean
  transferAddsYear?: boolean
  minPeriod?: number
  maxPeriod?: number
  whoisPrivacyAllowed?: boolean
  error?: string
}

export type PaymentMethod = 'stripe' | 'paypal' | 'nowpayments'

export type DomainRequirement = {
  domain: string
  passportNumberRequired: boolean
  companyRegistrationNumberRequired: boolean
  taxNumberRequired: boolean
  additionalData: RequirementSpec[]
  customerAdditionalData: RequirementSpec[]
}

export type RequirementSpec = {
  name: string
  description: string
  required: boolean
  type: string
  pattern?: string
  syntax?: string
  options?: {description: string; value: string; requires?: string[]}[]
}

export type CheckoutItem = {
  domain: string
  years?: number
  whoisPrivacy?: boolean
  autoRenew?: boolean
}

export type Registrant = {
  firstName: string
  lastName: string
  email: string
  phoneCountryCode: string
  phoneSubscriber: string
  street: string
  city: string
  zipcode: string
  country: string
  state?: string
  organization?: string
  phoneAreaCode?: string
  taxIdType?: string
  taxIdValue?: string
  companyRegistrationNumber?: string
  passportNumber?: string
  socialSecurityNumber?: string
}

export type CheckoutResponse = {
  orderId: string
  checkoutUrl: string
  subtotalCents: number
  taxCents?: number
  totalCents: number
  currency: string
  paymentMethod?: string
}

export type OrderItem = {
  domain: string
  status: string
  registeredAt?: string
  expiresAt?: string
  nameServers?: string[]
  error?: string
}

export type Order = {
  orderId: string
  status: string
  paidAt?: string
  checkoutUrl?: string
  error?: string
  items: OrderItem[]
}

/**
 * What a result costs to register for the first year, in whole US dollars.
 * Premium names carry a registry-specific price that replaces the TLD's.
 */
export function registrationPrice(result: AvailabilityResult) {
  return result.isPremium && result.premiumPrice != null
    ? result.premiumPrice
    : result.price
}

/** An order stops changing once it is provisioned or has failed. */
export function isOrderSettled(order: Order) {
  return order.status === 'provisioned' || order.status === 'failed'
}

/**
 * `at.marque.partner.listPricing` - list offered TLDs and standard pricing.
 */
export async function listPricing(
  client: Client,
): Promise<{tlds: TldPricing[]}> {
  return client.call(listPricingSchema, {}, proxyToMarque)
}

/**
 * `at.marque.partner.checkAvailability` - check 1-500 candidate domains with
 * live (possibly premium) pricing. Each result is independent; a row-level
 * failure surfaces in that row's `error` field rather than throwing.
 */
export async function checkAvailability(
  client: Client,
  domains: string[],
): Promise<{results: AvailabilityResult[]}> {
  return client.call(checkAvailabilitySchema, {domains}, proxyToMarque)
}

/**
 * `at.marque.partner.getRequirements` - registry-specific fields that must be
 * collected before checkout.
 */
export async function getRequirements(
  client: Client,
  domains: string[],
): Promise<{results: DomainRequirement[]}> {
  return client.call(getRequirementsSchema, {domains}, proxyToMarque)
}

/**
 * `at.marque.partner.createCheckout` - validate an order and create a hosted
 * payment page. Redirect the user to the returned `checkoutUrl`.
 */
export async function createCheckout(
  client: Client,
  input: {
    items: CheckoutItem[]
    registrant: Registrant
    paymentMethod?: PaymentMethod
    successUrl: string
    cancelUrl: string
  },
): Promise<CheckoutResponse> {
  return client.call(createCheckoutSchema, input, proxyToMarque)
}

/**
 * `at.marque.partner.getOrder` - poll payment and provisioning status. Poll
 * until `provisioned` or `failed`, then inspect each item individually.
 */
export async function getOrder(
  client: Client,
  orderId: string,
): Promise<Order> {
  return client.call(getOrderSchema, {orderId}, proxyToMarque)
}
