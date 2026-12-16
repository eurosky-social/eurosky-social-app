type Official = typeof import('./official')

/** Loads the list as a build for `platform` with these settings would. */
function load({
  platform = 'web',
  experimental = true,
  hosted,
  tilesNative,
  screens = [],
}: {
  platform?: 'native' | 'web'
  /** `EXPO_PUBLIC_EXPERIMENTAL_WEB=true`. */
  experimental?: boolean
  /** `EXPO_PUBLIC_HOSTED_MINIS`. */
  hosted?: string
  /** `EXPO_PUBLIC_ENABLE_TILES_NATIVE`. */
  tilesNative?: string
  /** The screens the router knows. */
  screens?: string[]
} = {}): Official {
  const set = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  set('EXPO_PUBLIC_EXPERIMENTAL_WEB', experimental ? 'true' : undefined)
  set('EXPO_PUBLIC_HOSTED_MINIS', hosted)
  set('EXPO_PUBLIC_ENABLE_TILES_NATIVE', tilesNative)
  let module: Official | undefined
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({
      IS_NATIVE: platform === 'native',
      IS_WEB: platform === 'web',
    }))
    // A fresh copy of react-native, so this platform stays in this load.
    const {Platform}: typeof import('react-native') = require('react-native')
    Platform.OS = platform === 'web' ? 'web' : 'ios'
    jest.doMock('#/routes', () => ({
      router: {
        matchName: (name: string) => (screens.includes(name) ? {} : undefined),
      },
    }))
    module = require('./official')
  })
  return module!
}

/** The ids of those shown, leaving out our tiles, which need no setting. */
const ids = (official: Official) =>
  official
    .listedOfficialMinis()
    .filter(mini => mini.kind !== 'tile')
    .map(mini => mini.id)

/** The screens of Journeys and Weather, which the router always knows. */
const WEB_APPS = ['Journeys', 'Weather']

afterAll(() => {
  delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  delete process.env.EXPO_PUBLIC_HOSTED_MINIS
  delete process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE
})

describe('the list of official minis', () => {
  const {OFFICIAL_MINIS} = load()

  it('has our web apps, then our tiles, in that order', () => {
    expect(OFFICIAL_MINIS.map(mini => [mini.id, mini.kind])).toEqual([
      ['journeys', 'screen'],
      ['unpacked', 'hosted'],
      ['weather', 'screen'],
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

  it('holds only plain https addresses on mu.social', () => {
    for (const mini of OFFICIAL_MINIS) {
      if (mini.kind !== 'hosted') continue
      const url = new URL(mini.url)
      expect(url.protocol).toBe('https:')
      expect(url.hostname.endsWith('.mu.social')).toBe(true)
      expect(url.username + url.password + url.port).toBe('')
      // Nothing rides along: no path, no parameters, no fragment.
      expect(url.pathname + url.search + url.hash).toBe('/')
    }
  })

  it('gives each screen a path of its own, with nothing riding along', () => {
    for (const mini of OFFICIAL_MINIS) {
      if (mini.kind !== 'screen') continue
      expect(mini.path).toMatch(/^\/[a-z-]+$/)
    }
  })
})

describe('official tiles', () => {
  const {OFFICIAL_MINIS, officialTileUri, listedOfficialMinis} = load()
  const tiles = OFFICIAL_MINIS.filter(mini => mini.kind === 'tile')

  it('are addressed in the account of mu, by the key of their record', () => {
    expect(officialTileUri({...tiles[0], rkey: '3n3mp4jg26k2v'})).toBe(
      'at://did:plc:fivmz34azxgjafrk6ogns7k5/ing.dasl.masl/3n3mp4jg26k2v',
    )
    expect(officialTileUri({...tiles[0], rkey: undefined})).toBeUndefined()
  })

  it('show once they have been published, and only then', () => {
    const shown = listedOfficialMinis().map(mini => mini.id)
    for (const tile of tiles) {
      expect(shown.includes(tile.id)).toBe(tile.rkey !== undefined)
    }
  })

  it('have the key of a record, where they have one', () => {
    for (const tile of tiles) {
      if (tile.rkey) expect(tile.rkey).toMatch(/^[2-7a-z]{13}$/)
    }
  })
})

describe('our web apps', () => {
  it('show only when the build names them', () => {
    const official = load({screens: WEB_APPS})
    expect(official.HOSTED_MINIS_SHOWN).toEqual([])
    expect(ids(official)).toEqual([])
    expect(official.hostedMiniUrl('unpacked')).toBeUndefined()
  })

  it('show one by one', () => {
    expect(ids(load({screens: WEB_APPS, hosted: 'weather'}))).toEqual([
      'weather',
    ])
    const official = load({screens: WEB_APPS, hosted: 'unpacked'})
    expect(ids(official)).toEqual(['unpacked'])
    expect(official.hostedMiniUrl('unpacked')).toBe(
      'https://unpacked.mu.social',
    )
  })

  it('keep the order of the list, whatever order the build names them in', () => {
    expect(
      ids(load({screens: WEB_APPS, hosted: ' weather, unpacked , journeys ,'})),
    ).toEqual(['journeys', 'unpacked', 'weather'])
  })

  it('cannot be added to by the setting', () => {
    const official = load({hosted: 'true,https://example.com,advent'})
    expect(ids(official)).toEqual([])
    expect(official.hostedMiniUrl('https://example.com')).toBeUndefined()
    expect(official.hostedMiniUrl('')).toBeUndefined()
  })

  it('are not opened as an address when they are screens of this app', () => {
    const official = load({screens: WEB_APPS, hosted: 'journeys,weather'})
    expect(official.hostedMiniUrl('journeys')).toBeUndefined()
    expect(official.hostedMiniUrl('weather')).toBeUndefined()
  })

  it('show nothing outside the experimental web build, whatever is named', () => {
    const official = load({
      experimental: false,
      screens: WEB_APPS,
      hosted: 'journeys,unpacked,weather',
    })
    expect(official.HOSTED_MINIS_SHOWN).toEqual([])
    expect(ids(official)).toEqual([])
    expect(official.hostedMiniUrl('unpacked')).toBeUndefined()
  })

  it('show nothing in a native build, even one with tiles and the switch set', () => {
    const official = load({
      platform: 'native',
      screens: WEB_APPS,
      hosted: 'journeys,unpacked,weather',
      tilesNative: 'true',
    })
    expect(ids(official)).toEqual([])
    expect(official.hostedMiniUrl('unpacked')).toBeUndefined()
    // mu's own tiles are there all the same.
    expect(official.listedOfficialMinis().length).toBeGreaterThan(0)
  })
})

describe('hostedMiniHost', () => {
  it('is the host of the address', () => {
    const {OFFICIAL_MINIS, hostedMiniHost} = load()
    const unpacked = OFFICIAL_MINIS[1]
    expect(unpacked.kind === 'hosted' && hostedMiniHost(unpacked)).toBe(
      'unpacked.mu.social',
    )
  })
})

describe('officialMiniShareUrl', () => {
  const {OFFICIAL_MINIS, officialMiniShareUrl} = load()
  const byId = (id: string) => {
    const mini = OFFICIAL_MINIS.find(m => m.id === id)
    if (!mini || mini.kind === 'tile') throw new Error(id)
    return mini
  }

  it.each([
    ['journeys', 'https://e.mu.social/journeys'],
    ['weather', 'https://e.mu.social/weather'],
  ])(
    'gives %s on the experimental web build, which has its page',
    (id, url) => {
      expect(officialMiniShareUrl(byId(id))).toBe(url)
    },
  )

  it('gives a hosted mini its own address', () => {
    expect(officialMiniShareUrl(byId('unpacked'))).toBe(
      'https://unpacked.mu.social',
    )
  })
})

// A module of its own, so that its names are not shared with other tests.
export {}
