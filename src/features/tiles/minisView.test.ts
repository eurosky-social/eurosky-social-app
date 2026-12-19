import {afterEach, describe, expect, it} from '@jest/globals'
import {act, renderHook} from '@testing-library/react-native'

import {minisView, setMinisView, useMinisView} from './minisView'
import {minisSearch, setMinisSearch, useMinisSearch} from './search'

afterEach(() => {
  act(() => {
    setMinisView('discover')
    setMinisSearch('')
  })
})

describe('the face of the Minis page', () => {
  it('is Discover to begin with', () => {
    expect(minisView()).toBe('discover')
  })

  it('reaches whoever shows it, as it is chosen', () => {
    const {result} = renderHook(() => useMinisView())
    expect(result.current).toBe('discover')
    act(() => setMinisView('yours'))
    expect(result.current).toBe('yours')
    act(() => setMinisView('discover'))
    expect(result.current).toBe('discover')
  })
})

describe('the search among the minis', () => {
  it('is empty to begin with', () => {
    expect(minisSearch()).toBe('')
  })

  it('reaches whoever searches, as it is typed', () => {
    const {result} = renderHook(() => useMinisSearch())
    act(() => setMinisSearch('gho'))
    expect(result.current).toBe('gho')
    act(() => setMinisSearch(''))
    expect(result.current).toBe('')
  })
})
