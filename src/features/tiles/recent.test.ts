import {byRecentUse, noteTileOpened, tilesOpenedAt} from './recent'

/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
jest.mock('#/storage', () => ({
  device: {
    get: ([key]: [string]) => mockStore.get(key),
    set: ([key]: [string], value: unknown) => void mockStore.set(key, value),
  },
}))

beforeEach(() => mockStore.clear())

const install = (uri: string, createdAt: string) => ({tile: {uri}, createdAt})

describe('noteTileOpened', () => {
  it('remembers when each tile was last opened', () => {
    noteTileOpened('at://a', 1000)
    noteTileOpened('at://b', 2000)
    noteTileOpened('at://a', 3000)
    expect(tilesOpenedAt()).toEqual({'at://a': 3000, 'at://b': 2000})
  })

  it('lets the oldest go once there are too many', () => {
    for (let i = 0; i < 205; i++) noteTileOpened(`at://${i}`, i + 1)
    const opened = tilesOpenedAt()
    expect(Object.keys(opened)).toHaveLength(200)
    expect(opened['at://0']).toBeUndefined()
    expect(opened['at://204']).toBe(205)
  })
})

describe('byRecentUse', () => {
  it('puts the tile used last first, an install counting as a use', () => {
    const old = install('at://old', '2026-11-01T00:00:00.000Z')
    const played = install('at://played', '2026-11-02T00:00:00.000Z')
    const fresh = install('at://fresh', '2026-12-03T00:00:00.000Z')
    const opened = {'at://played': Date.parse('2026-12-04T00:00:00.000Z')}
    expect(
      byRecentUse([old, played, fresh], opened).map(i => i.tile.uri),
    ).toEqual(['at://played', 'at://fresh', 'at://old'])
  })

  it('goes by install date alone when nothing has been opened', () => {
    const one = install('at://one', '2026-11-01T00:00:00.000Z')
    const two = install('at://two', 'not a date')
    expect(byRecentUse([two, one], {}).map(i => i.tile.uri)).toEqual([
      'at://one',
      'at://two',
    ])
  })
})
