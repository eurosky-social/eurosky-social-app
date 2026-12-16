import {act, renderHook} from '@testing-library/react-native'

import {useWaitedTooLong} from '../slow'

beforeEach(() => {
  jest.useFakeTimers()
})
afterEach(() => {
  jest.useRealTimers()
})

describe('useWaitedTooLong', () => {
  it('turns true once waiting lasts the limit, and stays true', () => {
    const {result, rerender} = renderHook(
      ({waiting}: {waiting: boolean}) => useWaitedTooLong(waiting, 5_000),
      {initialProps: {waiting: true}},
    )
    expect(result.current).toBe(false)
    act(() => jest.advanceTimersByTime(5_000))
    expect(result.current).toBe(true)
    rerender({waiting: false})
    rerender({waiting: true})
    expect(result.current).toBe(true)
  })

  it('stays false when the wait ends in time', () => {
    const {result, rerender} = renderHook(
      ({waiting}: {waiting: boolean}) => useWaitedTooLong(waiting, 5_000),
      {initialProps: {waiting: true}},
    )
    act(() => jest.advanceTimersByTime(4_000))
    rerender({waiting: false})
    act(() => jest.advanceTimersByTime(5_000))
    expect(result.current).toBe(false)
  })
})
