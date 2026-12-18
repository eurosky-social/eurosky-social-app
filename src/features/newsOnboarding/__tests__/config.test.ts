import {getProduct} from '#/config/product'
import {isPrototypeEnabled} from '../config'

it('is on only for development builds of the news product', () => {
  expect(isPrototypeEnabled(getProduct('news'), true)).toBe(true)
  expect(isPrototypeEnabled(getProduct('news'), false)).toBe(false)
  expect(isPrototypeEnabled(getProduct('social'), true)).toBe(false)
})
