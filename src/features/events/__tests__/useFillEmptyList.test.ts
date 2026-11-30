import {
  getNextPage,
  MAX_EMPTY_PAGES,
  shouldFillEmptyList,
} from '../useFillEmptyList'

const stuck = {
  isEmpty: true,
  hasNextPage: true,
  isFetching: false,
  hasError: false,
  pageParams: [undefined],
}

describe('shouldFillEmptyList', () => {
  it('fetches on while nothing is shown', () => {
    expect(shouldFillEmptyList(stuck)).toBe(true)
  })

  it('stops after a few pages', () => {
    const params = (n: number) => [
      undefined,
      ...Array.from({length: n - 1}, (_, i) => `c${i}`),
    ]
    expect(
      shouldFillEmptyList({...stuck, pageParams: params(MAX_EMPTY_PAGES - 1)}),
    ).toBe(true)
    expect(
      shouldFillEmptyList({...stuck, pageParams: params(MAX_EMPTY_PAGES)}),
    ).toBe(false)
  })

  it.each([
    ['something is shown', {isEmpty: false}],
    ['there is no next page', {hasNextPage: false}],
    ['a page is loading', {isFetching: true}],
    ['the last page failed', {hasError: true}],
  ])('waits when %s', (_name, change) => {
    expect(shouldFillEmptyList({...stuck, ...change})).toBe(false)
  })
})

describe('getNextPage', () => {
  it('follows the cursor', () => {
    expect(getNextPage({cursor: 'b'}, [], 'a', [undefined, 'a'])).toBe('b')
  })

  it('ends the list without a cursor or on one it has seen', () => {
    expect(getNextPage({}, [], undefined, [undefined])).toBeUndefined()
    expect(
      getNextPage({cursor: 'a'}, [], 'b', [undefined, 'a', 'b']),
    ).toBeUndefined()
  })
})
