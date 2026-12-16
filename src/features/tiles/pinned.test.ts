/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
jest.mock('#/storage', () => ({
  device: {
    get: ([key]: [string]) => mockStore.get(key),
    set: ([key]: [string], value: unknown) => void mockStore.set(key, value),
  },
}))

beforeEach(() => mockStore.clear())

/* A fresh copy each time: the module remembers what it last read. */
function loadPinned() {
  let mod!: typeof import('./pinned')
  jest.isolateModules(() => {
    mod = require('./pinned')
  })
  return mod
}

const uri = (n: number) => `at://did:plc:author/ing.dasl.masl/tile${n}`

describe('the minis pinned to the side column', () => {
  it('keeps them in the order they were pinned, each once', () => {
    const pinned = loadPinned()
    expect(pinned.pinTile(uri(1))).toBe(true)
    expect(pinned.pinTile(uri(2))).toBe(true)
    expect(pinned.pinTile(uri(1))).toBe(true)
    expect(pinned.pinnedTiles()).toEqual([uri(1), uri(2)])
    expect(mockStore.get('pinnedTiles')).toEqual([uri(1), uri(2)])
  })

  it('unpins one and leaves the rest', () => {
    mockStore.set('pinnedTiles', [uri(1), uri(2), uri(3)])
    const pinned = loadPinned()
    pinned.unpinTile(uri(2))
    expect(pinned.pinnedTiles()).toEqual([uri(1), uri(3)])
  })

  it('moves one to the place of another, up or down', () => {
    mockStore.set('pinnedTiles', [uri(1), uri(2), uri(3), uri(4)])
    const pinned = loadPinned()
    pinned.movePinnedTile(uri(4), uri(2))
    expect(pinned.pinnedTiles()).toEqual([uri(1), uri(4), uri(2), uri(3)])
    pinned.movePinnedTile(uri(1), uri(2))
    expect(pinned.pinnedTiles()).toEqual([uri(4), uri(2), uri(1), uri(3)])
    pinned.movePinnedTile(uri(9), uri(2))
    pinned.movePinnedTile(uri(3), uri(3))
    expect(pinned.pinnedTiles()).toEqual([uri(4), uri(2), uri(1), uri(3)])
  })

  it('takes no more than the column holds', () => {
    const pinned = loadPinned()
    for (let n = 0; n < pinned.MAX_PINNED; n++) {
      expect(pinned.pinTile(uri(n))).toBe(true)
    }
    expect(pinned.pinTile(uri(99))).toBe(false)
    expect(pinned.pinnedTiles()).toHaveLength(pinned.MAX_PINNED)
  })

  it('reads nothing from storage that is not a list of addresses', () => {
    mockStore.set('pinnedTiles', {not: 'a list'})
    expect(loadPinned().pinnedTiles()).toEqual([])
    mockStore.set('pinnedTiles', [uri(1), 7, null])
    expect(loadPinned().pinnedTiles()).toEqual([uri(1)])
  })
})

// A module of its own, so that its names are not shared with other tests.
export {}
