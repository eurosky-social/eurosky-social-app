import {PRODUCT, type ProductConfig} from '#/config/product'
import {IS_DEV} from '#/env'

/**
 * The onboarding prototype runs on invented headlines under real outlet names,
 * so it exists only in local development builds of the news product.
 */
export function isPrototypeEnabled(
  product: ProductConfig = PRODUCT,
  dev: boolean = IS_DEV,
) {
  return dev && product.id === 'news'
}

export const ONBOARDING_PROTOTYPE_ENABLED = isPrototypeEnabled()
