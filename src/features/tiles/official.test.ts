type Official = typeof import('./official')

/** Loads the list as a build for `platform` with these settings would. */
function load({
  platform = 'web',
  hosted,
  tilesNative,
  podcasts = false,
  screens = [],
}: {
  platform?: 'native' | 'web'
  /** `EXPO_PUBLIC_HOSTED_MINIS`. */
  hosted?: string
  /** `EXPO_PUBLIC_ENABLE_TILES_NATIVE`. */
  tilesNative?: string
  /** Whether the podcast player's two settings are set. */
  podcasts?: boolean
  /** The screens the router knows. */
  screens?: string[]
} = {}): Official {
  const set = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  set('EXPO_PUBLIC_HOSTED_MINIS', hosted)
  set('EXPO_PUBLIC_ENABLE_TILES_NATIVE', tilesNative)
  set('EXPO_PUBLIC_ENABLE_PODCASTS', podcasts ? 'true' : undefined)
  set(
    'EXPO_PUBLIC_PODCAST_PROXY_URL',
    podcasts ? 'https://podcasts.test' : undefined,
  )
  let module: Official | undefined
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({
      IS_NATIVE: platform === 'native',
      IS_WEB: platform === 'web',
    }))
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
  delete process.env.EXPO_PUBLIC_HOSTED_MINIS
  delete process.env.EXPO_PUBLIC_ENABLE_TILES_NATIVE
  delete process.env.EXPO_PUBLIC_ENABLE_PODCASTS
  delete process.env.EXPO_PUBLIC_PODCAST_PROXY_URL
})

describe('the list of official minis', () => {
  const {OFFICIAL_MINIS} = load()

  it('has our web apps, then the podcast player, then our tiles, in that order', () => {
    expect(OFFICIAL_MINIS.map(mini => [mini.id, mini.kind])).toEqual([
      ['journeys', 'screen'],
      ['unpacked', 'hosted'],
      ['weather', 'screen'],
      ['podcasts', 'screen'],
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
    const official = load({hosted: 'true,https://example.com,podcasts'})
    expect(ids(official)).toEqual([])
    expect(official.hostedMiniUrl('https://example.com')).toBeUndefined()
    expect(official.hostedMiniUrl('')).toBeUndefined()
  })

  it('are not opened as an address when they are screens of this app', () => {
    const official = load({screens: WEB_APPS, hosted: 'journeys,weather'})
    expect(official.hostedMiniUrl('journeys')).toBeUndefined()
    expect(official.hostedMiniUrl('weather')).toBeUndefined()
  })

  it('show nothing in a native build without tiles, where there is no Minis tab', () => {
    const official = load({
      platform: 'native',
      screens: WEB_APPS,
      hosted: 'journeys,unpacked',
    })
    expect(official.listedOfficialMinis()).toEqual([])
    expect(official.hostedMiniUrl('unpacked')).toBeUndefined()
  })

  it('show in a native build with tiles', () => {
    expect(
      ids(
        load({
          platform: 'native',
          screens: WEB_APPS,
          hosted: 'journeys,unpacked',
          tilesNative: 'true',
        }),
      ),
    ).toEqual(['journeys', 'unpacked'])
  })
})

describe('the podcast player', () => {
  it('shows once its feature is switched on and its screen is there', () => {
    expect(ids(load({podcasts: true, screens: ['Podcasts']}))).toEqual([
      'podcasts',
    ])
  })

  it('does not show in a build whose code has no such screen', () => {
    expect(ids(load({podcasts: true}))).toEqual([])
  })

  it('does not show with the feature switched off', () => {
    expect(ids(load({screens: ['Podcasts']}))).toEqual([])
  })

  it('comes after our web apps', () => {
    expect(
      ids(
        load({
          hosted: 'journeys,unpacked',
          podcasts: true,
          screens: [...WEB_APPS, 'Podcasts'],
        }),
      ),
    ).toEqual(['journeys', 'unpacked', 'podcasts'])
  })

  it('is not opened as an address', () => {
    const official = load({podcasts: true, screens: ['Podcasts']})
    expect(official.hostedMiniUrl('podcasts')).toBeUndefined()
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
