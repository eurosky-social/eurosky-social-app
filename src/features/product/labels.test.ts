import {getProduct} from '#/config/product'
import {showsLabelerBadges} from './labels'

it('hides informational labeler badges in news', () => {
  expect(showsLabelerBadges(getProduct('news'))).toBe(false)
})

it('keeps informational labeler badges in social', () => {
  expect(showsLabelerBadges(getProduct('social'))).toBe(true)
})
