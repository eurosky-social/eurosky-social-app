type Official = typeof import('./official')

/** Loads the list as a build for `platform` with these settings would. */
function load({
  platform = 'web',
  tilesNative,
}: {
  platform?: 'native' | 'web'
  /** `EXPO_PUBLIC_ENABLE_TILES_NATIVE`. */
  tilesNative?: string
} = {}): Official {
  if (tilesNative === undefined) {
    delete process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE
  } else {
    process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE = tilesNative
  }
  let module: Official | undefined
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({
      IS_NATIVE: platform === 'native',
      IS_WEB: platform === 'web',
    }))
    module = require('./official')
  })
  return module!
}

afterAll(() => {
  delete process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE
})

describe('the list of official minis', () => {
  const {OFFICIAL_MINIS} = load()

  it('has the advent calendar and the four quiet minis, in that order', () => {
    expect(OFFICIAL_MINIS.map(mini => [mini.id, mini.kind])).toEqual([
      ['advent', 'tile'],
      ['breathe', 'tile'],
      ['bubble-wrap', 'tile'],
      ['rake-the-sand', 'tile'],
      ['kirigami', 'tile'],
    ])
  })

  it('names each one once', () => {
    const all = OFFICIAL_MINIS.map(mini => mini.id)
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('official tiles', () => {
  const {OFFICIAL_MINIS, officialTileUri, listedOfficialMinis} = load()

  it('are addressed in the account of mu, by the key of their record', () => {
    expect(officialTileUri({...OFFICIAL_MINIS[0], rkey: '3n3mp4jg26k2v'})).toBe(
      'at://did:plc:fivmz34azxgjafrk6ogns7k5/ing.dasl.masl/3n3mp4jg26k2v',
    )
    expect(
      officialTileUri({...OFFICIAL_MINIS[0], rkey: undefined}),
    ).toBeUndefined()
  })

  it('show once they have been published, and only then', () => {
    const shown = listedOfficialMinis().map(mini => mini.id)
    for (const tile of OFFICIAL_MINIS) {
      expect(shown.includes(tile.id)).toBe(tile.rkey !== undefined)
    }
  })

  it('have the key of a record, where they have one', () => {
    for (const tile of OFFICIAL_MINIS) {
      if (tile.rkey) expect(tile.rkey).toMatch(/^[2-7a-z]{13}$/)
    }
  })

  it('show nothing in a native build without tiles, where there is no Minis tab', () => {
    expect(load({platform: 'native'}).listedOfficialMinis()).toEqual([])
  })

  it('show in a native build with tiles', () => {
    expect(
      load({platform: 'native', tilesNative: 'true'}).listedOfficialMinis()
        .length,
    ).toBe(5)
  })
})
