import {type useEffect, type useState} from 'react'
import {act, renderHook, waitFor} from '@testing-library/react-native'

import {useNewsLocation} from '..'
import {getPosition, permission} from '../position'
import type * as Towns from '../towns'

/* One account's storage, in memory, so the hook reads what it writes. */
const mockValues = new Map<string, unknown>()
const mockListeners = new Set<() => void>()
jest.mock('#/storage', () => {
  const react = jest.requireActual<{
    useEffect: typeof useEffect
    useState: typeof useState
  }>('react')
  const key = (scopes: string[]) => scopes.join(':')
  const notify = () => mockListeners.forEach(listener => listener())
  const account = {
    get: (scopes: string[]) => mockValues.get(key(scopes)),
    set: (scopes: string[], value: unknown) => {
      mockValues.set(key(scopes), value)
      notify()
    },
    remove: (scopes: string[]) => {
      mockValues.delete(key(scopes))
      notify()
    },
  }
  return {
    account,
    useStorage: (_storage: unknown, scopes: string[]) => {
      const [, setTick] = react.useState(0)
      react.useEffect(() => {
        const listener = () => setTick(n => n + 1)
        mockListeners.add(listener)
        return () => {
          mockListeners.delete(listener)
        }
      }, [])
      return [
        mockValues.get(key(scopes)),
        (value: unknown) => account.set(scopes, value),
      ]
    },
  }
})

let mockDid = 'did:plc:reader0'
jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: {did: mockDid}}),
}))

jest.mock('../position', () => ({
  canLocate: () => true,
  permission: jest.fn(),
  getPosition: jest.fn(),
}))

/* Two towns are enough to name a place and tell its country. */
jest.mock('../towns', () => {
  const actual = jest.requireActual<typeof Towns>('../towns')
  const towns = actual.parseTowns(
    'de|Brandenburg\nnl|Limburg',
    'Potsdam|0|5240|1306\nKerkrade|1|5087|607',
  )
  return {...actual, loadTowns: () => Promise.resolve(towns)}
})

const POTSDAM = {
  status: 'found',
  lat: 52.4,
  lon: 13.06,
  accuracy: 1800,
} as const

/*
 * The hook keeps what happened this session at module level, for each
 * account, so each test signs in as an account of its own.
 */
let tests = 0
const key = (name: string) => `${mockDid}:${name}`

beforeEach(() => {
  jest.clearAllMocks()
  mockValues.clear()
  mockDid = `did:plc:reader${++tests}`
})

describe('useNewsLocation', () => {
  it('offers to share, and saves the position with its country when shared', async () => {
    jest.mocked(permission).mockResolvedValue('prompt')
    jest.mocked(getPosition).mockResolvedValue(POTSDAM)
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() => expect(result.current.location.status).toBe('none'))
    expect(getPosition).not.toHaveBeenCalled()

    await act(() => result.current.share())
    expect(result.current.location).toMatchObject({
      status: 'shared',
      location: {lat: 52.4, lon: 13.06, accuracy: 1800, country: 'de'},
    })
    expect(result.current.country).toBe('de')
  })

  it('never finds a location by itself for an account that has not shared one', async () => {
    jest.mocked(permission).mockResolvedValue('granted')
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() => expect(result.current.location.status).toBe('none'))
    expect(getPosition).not.toHaveBeenCalled()
  })

  it('finds a shared location again quietly when the browser still allows it', async () => {
    mockValues.set(key('newsLocation'), {
      lat: 52.39,
      lon: 13.05,
      country: 'de',
      sharedAt: 1,
      updatedAt: 1,
    })
    jest.mocked(permission).mockResolvedValue('granted')
    jest.mocked(getPosition).mockResolvedValue(POTSDAM)
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() =>
      expect(result.current.location).toMatchObject({
        status: 'shared',
        location: {lat: 52.4, sharedAt: 1},
      }),
    )
    const shared = result.current.location
    expect(
      shared.status === 'shared' && shared.location.updatedAt,
    ).toBeGreaterThan(1)
  })

  it('forgets a shared location when the browser stops allowing it', async () => {
    mockValues.set(key('newsLocation'), {
      lat: 52.4,
      lon: 13.06,
      country: 'de',
      sharedAt: 1,
      updatedAt: 1,
    })
    jest.mocked(permission).mockResolvedValue('denied')
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() =>
      expect(result.current.location).toEqual({
        status: 'blocked',
        turnedOff: true,
      }),
    )
    expect(mockValues.has(key('newsLocation'))).toBe(false)
  })

  it('removes the location, and says the browser can still be asked', async () => {
    jest.mocked(permission).mockResolvedValue('granted')
    jest.mocked(getPosition).mockResolvedValue(POTSDAM)
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() => expect(result.current.location.status).toBe('none'))
    await act(() => result.current.share())
    act(() => result.current.remove())
    expect(result.current.location).toEqual({status: 'none', note: 'removed'})
    expect(mockValues.get(key('newsLocationRemoved'))).toBe(true)
  })

  it('says when the browser refuses, or cannot find the device', async () => {
    jest.mocked(permission).mockResolvedValue('prompt')
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() => expect(result.current.location.status).toBe('none'))

    jest.mocked(getPosition).mockResolvedValue({status: 'denied'})
    await act(() => result.current.share())
    expect(result.current.location).toEqual({
      status: 'blocked',
      turnedOff: false,
    })

    jest.mocked(getPosition).mockResolvedValue({status: 'unavailable'})
    await act(() => result.current.share())
    expect(result.current.location).toEqual({
      status: 'none',
      note: 'unavailable',
    })

    jest.mocked(getPosition).mockResolvedValue({status: 'dismissed'})
    await act(() => result.current.share())
    expect(result.current.location).toEqual({status: 'none', note: 'noAnswer'})
  })

  it('says there was no answer after 15 seconds, then takes a late one', async () => {
    jest.useFakeTimers()
    try {
      jest.mocked(permission).mockResolvedValue('prompt')
      let answer!: (result: typeof POTSDAM) => void
      jest.mocked(getPosition).mockReturnValue(
        new Promise(resolve => {
          answer = resolve
        }),
      )
      const {result} = renderHook(() => useNewsLocation())
      await waitFor(() => expect(result.current.location.status).toBe('none'))

      let sharing!: Promise<void>
      act(() => {
        sharing = result.current.share()
      })
      expect(result.current.location.status).toBe('asking')
      await act(() => {
        jest.advanceTimersByTime(15000)
        return Promise.resolve()
      })
      expect(result.current.location).toEqual({
        status: 'none',
        note: 'noAnswer',
      })

      await act(async () => {
        answer(POTSDAM)
        await sharing
      })
      expect(result.current.location.status).toBe('shared')
    } finally {
      jest.useRealTimers()
    }
  })

  it('keeps each account’s location apart', async () => {
    mockValues.set(key('newsLocation'), {
      lat: 52.4,
      lon: 13.06,
      country: 'de',
      sharedAt: 1,
      updatedAt: 1,
    })
    jest.mocked(permission).mockResolvedValue('unknown')
    mockDid = `${mockDid}-other`
    const {result} = renderHook(() => useNewsLocation())
    await waitFor(() => expect(result.current.location.status).toBe('none'))
    expect(result.current.country).toBeUndefined()
  })
})
