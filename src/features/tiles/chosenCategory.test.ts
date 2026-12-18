import {afterEach, describe, expect, it} from '@jest/globals'
import {act, renderHook} from '@testing-library/react-native'

import {
  chooseCategory,
  chosenCategory,
  useChosenCategory,
} from './chosenCategory'

afterEach(() => {
  act(() => chooseCategory(undefined))
})

describe('the chosen category', () => {
  it('is the whole tab to begin with', () => {
    expect(chosenCategory()).toBeUndefined()
  })

  it('is kept once chosen, and given up for the whole tab', () => {
    chooseCategory('games')
    expect(chosenCategory()).toBe('games')
    chooseCategory(undefined)
    expect(chosenCategory()).toBeUndefined()
  })

  it('reaches whoever shows it, as it is chosen', () => {
    const {result} = renderHook(() => useChosenCategory())
    expect(result.current).toBeUndefined()
    act(() => chooseCategory('tools'))
    expect(result.current).toBe('tools')
    act(() => chooseCategory('learn'))
    expect(result.current).toBe('learn')
  })
})
