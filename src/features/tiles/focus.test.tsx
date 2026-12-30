import {type PropsWithChildren} from 'react'
import {NavigationContext} from '@react-navigation/native'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {useIsScreenFocused} from './focus'
import {useTilePlay} from './play'

const mockPaused = jest.fn<Promise<unknown>, unknown[]>()

jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: (d: {message?: string}) => d.message ?? ''}),
}))
jest.mock('@tanstack/react-query', () => ({useQueryClient: () => ({})}))
jest.mock('#/logger', () => ({logger: {warn: jest.fn()}}))
jest.mock('#/state/session', () => ({useAppviewClient: () => ({})}))
jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('./policy', () => ({
  fetchTilesPaused: (...args: unknown[]) => mockPaused(...args),
  useTilesPolicy: () => ({enabled: true}),
}))
jest.mock('./author', () => ({
  fetchIsTrustedTile: () => Promise.resolve(true),
}))

const TILE = {uri: 'at://did:plc:author/ing.dasl.masl/jukebox'} as const

/** A screen as React Navigation hands it to what is rendered in it. */
function screen(focused = true) {
  const listeners = {focus: new Set<() => void>(), blur: new Set<() => void>()}
  const navigation = {
    isFocused: () => focused,
    addListener: (type: 'focus' | 'blur', fn: () => void) => {
      listeners[type].add(fn)
      return () => void listeners[type].delete(fn)
    },
  }
  return {
    wrapper: ({children}: PropsWithChildren) => (
      <NavigationContext.Provider value={navigation as never}>
        {children}
      </NavigationContext.Provider>
    ),
    leave: () => {
      focused = false
      listeners.blur.forEach(fn => fn())
    },
    comeBack: () => {
      focused = true
      listeners.focus.forEach(fn => fn())
    },
    listening: () => listeners.focus.size + listeners.blur.size,
  }
}

beforeEach(() => {
  mockPaused.mockReset().mockResolvedValue(false)
})

describe('useIsScreenFocused', () => {
  it('follows its screen as it is left and come back to', () => {
    const s = screen()
    const {result, unmount} = renderHook(() => useIsScreenFocused(), {
      wrapper: s.wrapper,
    })
    expect(result.current).toBe(true)
    act(() => s.leave())
    expect(result.current).toBe(false)
    act(() => s.comeBack())
    expect(result.current).toBe(true)
    unmount()
    expect(s.listening()).toBe(0)
  })

  it('starts out false in a screen that is not the one looked at', () => {
    const {result} = renderHook(() => useIsScreenFocused(), {
      wrapper: screen(false).wrapper,
    })
    expect(result.current).toBe(false)
  })

  it('is true where there is no screen to ask', () => {
    const {result} = renderHook(() => useIsScreenFocused())
    expect(result.current).toBe(true)
  })
})

describe('a tile and the screen it runs in', () => {
  function play(
    s: ReturnType<typeof screen>,
    {autoplay = false, load = () => Promise.resolve('the tile')} = {},
  ) {
    const onStop = jest.fn()
    const discard = jest.fn()
    const hook = renderHook(
      () => useTilePlay({tile: TILE, autoplay, load, discard, onStop}),
      {wrapper: s.wrapper},
    )
    return {...hook, onStop, discard}
  }

  it('is put away when its screen is left, and stays put away', async () => {
    const s = screen()
    const {result, onStop} = play(s)
    await act(() => result.current.activate())
    expect(result.current.status).toBe('active')
    expect(result.current.loaded).toBe('the tile')

    act(() => s.leave())
    expect(result.current.status).toBe('card')
    expect(result.current.loaded).toBe(undefined)
    expect(onStop).toHaveBeenCalledTimes(1)

    act(() => s.comeBack())
    expect(result.current.status).toBe('card')
  })

  it('does not start when its screen is left while it loads', async () => {
    const s = screen()
    let finish: (loaded: string) => void = () => {}
    const load = () => new Promise<string>(resolve => (finish = resolve))
    const {result, discard} = play(s, {load})
    let activating: Promise<void> = Promise.resolve()
    act(() => {
      activating = result.current.activate()
    })
    await waitFor(() => expect(result.current.status).toBe('loading'))
    act(() => s.leave())
    await act(async () => {
      // Past the checks, so that the tile is loading when it is finished.
      await new Promise(resolve => setTimeout(resolve, 0))
      finish('the tile')
      await activating
    })
    expect(result.current.status).toBe('card')
    expect(result.current.loaded).toBe(undefined)
    expect(discard).toHaveBeenCalledWith('the tile')
  })

  it('waits for its screen before playing by itself', async () => {
    const s = screen(false)
    const load = jest.fn(() => Promise.resolve('the tile'))
    const {result} = play(s, {autoplay: true, load})
    await act(() => new Promise(resolve => setTimeout(resolve, 0)))
    expect(load).not.toHaveBeenCalled()

    act(() => s.comeBack())
    await waitFor(() => expect(result.current.status).toBe('active'))
    expect(load).toHaveBeenCalledTimes(1)
  })
})
