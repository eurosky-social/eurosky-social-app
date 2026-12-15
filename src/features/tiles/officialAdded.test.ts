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

/* Fresh copies each time: the modules remember what they last read. */
function loadAdded() {
  let added!: typeof import('./officialAdded')
  let pinned!: typeof import('./pinned')
  jest.isolateModules(() => {
    added = require('./officialAdded')
    pinned = require('./pinned')
  })
  return {added, pinned}
}

describe('the official minis added to your own', () => {
  it('keeps each one once, the latest first', () => {
    const {added} = loadAdded()
    added.addOfficialMini('journeys')
    added.addOfficialMini('podcasts')
    added.addOfficialMini('journeys')
    expect(added.addedOfficialMiniIds()).toEqual(['podcasts', 'journeys'])
    expect(mockStore.get('addedOfficialMinis')).toEqual([
      'podcasts',
      'journeys',
    ])
  })

  it('unpins one that is removed', () => {
    const {added, pinned} = loadAdded()
    added.addOfficialMini('journeys')
    pinned.pinTile(added.officialPinKey('journeys'))
    pinned.pinTile('at://did:plc:author/ing.dasl.masl/tile')
    added.removeOfficialMini('journeys')
    expect(added.addedOfficialMiniIds()).toEqual([])
    expect(pinned.pinnedTiles()).toEqual([
      'at://did:plc:author/ing.dasl.masl/tile',
    ])
  })

  it('tells a pinned official mini from a pinned tile', () => {
    const {added} = loadAdded()
    expect(added.officialIdFromPinKey(added.officialPinKey('unpacked'))).toBe(
      'unpacked',
    )
    expect(
      added.officialIdFromPinKey('at://did:plc:author/ing.dasl.masl/tile'),
    ).toBeUndefined()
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
