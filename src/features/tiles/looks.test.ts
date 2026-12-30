import {noteTileLook, tileLooks, tileShortName} from './looks'
import {type TileRecord} from './resolve'

/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
const mockSet = jest.fn((key: string, value: unknown) => {
  mockStore.set(key, value)
})
jest.mock('#/storage', () => ({
  device: {
    get: ([key]: [string]) => mockStore.get(key),
    set: ([key]: [string], value: unknown) => mockSet(key, value),
  },
}))

jest.mock('./installs', () => ({useTileRecordQuery: jest.fn()}))

beforeEach(() => {
  mockStore.clear()
  mockSet.mockClear()
})

const DOOM = 'at://did:plc:author/ing.dasl.masl/doom'

function record(manifest: Record<string, unknown>): TileRecord {
  return {
    ref: {uri: DOOM},
    did: 'did:plc:author',
    pds: 'https://pds.test',
    manifest: {resources: {}, ...manifest},
  } as unknown as TileRecord
}

const ICON = {
  icons: [{src: '/icon.png', sizes: '128x128'}],
  resources: {
    '/icon.png': {src: {$link: 'bafyicon'}, 'content-type': 'image/png'},
  },
}

describe('noteTileLook', () => {
  it('remembers the short name and the icon', () => {
    noteTileLook(
      DOOM,
      record({name: 'Doom, the game', short_name: 'Doom', ...ICON}),
    )
    const look = tileLooks()[DOOM]
    expect(look.name).toBe('Doom')
    expect(look.icon?.url).toContain('bafyicon')
    expect(look.icon?.svg).toBe(false)
  })

  it('remembers a tile without an icon by its name', () => {
    noteTileLook(DOOM, record({name: 'Doom'}))
    expect(tileLooks()).toEqual({[DOOM]: {name: 'Doom'}})
  })

  it('writes only what has changed', () => {
    noteTileLook(DOOM, record({name: 'Doom', ...ICON}))
    noteTileLook(DOOM, record({name: 'Doom', ...ICON}))
    expect(mockSet).toHaveBeenCalledTimes(1)
    noteTileLook(DOOM, record({name: 'Doom II', ...ICON}))
    expect(tileLooks()[DOOM].name).toBe('Doom II')
  })

  it('does not forget a name for a record without one', () => {
    noteTileLook(DOOM, record({name: 'Doom'}))
    noteTileLook(DOOM, record({}))
    expect(tileLooks()[DOOM].name).toBe('Doom')
  })

  it('takes a name that is not a string for none', () => {
    expect(() =>
      noteTileLook(DOOM, record({name: 42, short_name: {x: 1}})),
    ).not.toThrow()
    expect(tileLooks()).toEqual({})
    noteTileLook(DOOM, record({name: 'Doom', short_name: ['D']}))
    expect(tileLooks()[DOOM].name).toBe('Doom')
  })

  it('shows no name that is not a string', () => {
    expect(tileShortName(record({name: 42}).manifest)).toBe('')
  })

  it('lets the oldest go once there are too many', () => {
    for (let i = 0; i < 205; i++) noteTileLook(`at://${i}`, record({name: 'A'}))
    const looks = tileLooks()
    expect(Object.keys(looks)).toHaveLength(200)
    expect(looks['at://0']).toBeUndefined()
    expect(looks['at://204']).toEqual({name: 'A'})
  })

  it('does without storage that cannot be written', () => {
    mockSet.mockImplementationOnce(() => {
      throw new Error('full')
    })
    expect(() => noteTileLook(DOOM, record({name: 'Doom'}))).not.toThrow()
  })
})
