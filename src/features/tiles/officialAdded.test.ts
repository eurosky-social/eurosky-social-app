/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
jest.mock('#/storage', () => ({
  device: {
    get: ([key]: [string]) => mockStore.get(key),
    set: ([key]: [string], value: unknown) => void mockStore.set(key, value),
  },
}))
jest.mock('./official', () => ({listedOfficialMinis: () => []}))

beforeEach(() => mockStore.clear())

/* A fresh copy each time: the module remembers what it last read. */
function loadAdded() {
  let added!: typeof import('./officialAdded')
  jest.isolateModules(() => {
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

// A module of its own, so that its names are not shared with other tests.
export {}
