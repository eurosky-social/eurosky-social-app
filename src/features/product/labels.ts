import {PRODUCT, type ProductConfig} from '#/config/product'

/**
 * Whether posts show informational labeler badges (e.g. "Bluesky Elder").
 * News hides them for now; moderation warnings and blurs are unaffected.
 */
export function showsLabelerBadges(product: ProductConfig = PRODUCT) {
  return product.id !== 'news'
}
