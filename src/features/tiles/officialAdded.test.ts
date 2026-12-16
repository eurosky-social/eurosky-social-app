import {renderHook} from '@testing-library/react-native'

/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
const mockGet = jest.fn(([key]: [string]) => mockStore.get(key))
jest.mock('#/storage', () => ({
  device: {
    get: (key: [string]) => mockGet(key),
    set: ([key]: [string], value: unknown) => void mockStore.set(key, value),
  },
}))
jest.mock('./official', () => ({listedOfficialMinis: () => []}))

beforeEach(() => {
  mockStore.clear()
  mockGet.mockClear()
})

/* A fresh copy each time: the module remembers what it last read. */
function loadAdded({experimental = true}: {experimental?: boolean} = {}) {
  let added!: typeof import('./officialAdded')
  jest.isolateModules(() => {
    jest.doMock('#/features/experimentalWeb/config', () => ({
      EXPERIMENTAL_WEB_ENABLED: experimental,
    }))
    added = require('./officialAdded')
  })
  return {added}
}

describe('the official minis added to your own', () => {
  it('keeps each one once, the latest first', () => {
    const {added} = loadAdded()
    added.addOfficialMini('journeys')
    added.addOfficialMini('weather')
    added.addOfficialMini('journeys')
    expect(added.addedOfficialMiniIds()).toEqual(['weather', 'journeys'])
    expect(mockStore.get('addedOfficialMinis')).toEqual(['weather', 'journeys'])
  })

  it('leaves a mini that is a tile to be installed as one', () => {
    const {added} = loadAdded()
    const base = {
      id: 'x',
      name: 'x',
      description: {id: 'x'},
      glyph: 'pin' as const,
      colour: '#000',
      screen: 'X',
      path: '/x' as const,
      inBuild: true,
    }
    expect(added.canAddOfficialMini({...base, kind: 'screen'})).toBe(true)
    expect(
      added.canAddOfficialMini({
        kind: 'tile',
        id: 'x',
        name: 'x',
        description: {id: 'x'},
      }),
    ).toBe(false)
  })
})

describe('useAddedOfficialMinis', () => {
  it('reads and subscribes to nothing outside the experimental web build', () => {
    mockStore.set('addedOfficialMinis', ['journeys'])
    const {added} = loadAdded({experimental: false})
    const {result} = renderHook(() => added.useAddedOfficialMinis())
    expect(result.current).toEqual([])
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('reads the device in the experimental web build', () => {
    const {added} = loadAdded()
    renderHook(() => added.useAddedOfficialMinis())
    expect(mockGet).toHaveBeenCalledWith(['addedOfficialMinis'])
  })
})

// A module of its own, so that its names are not shared with other tests.
export {}
