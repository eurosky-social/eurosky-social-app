type Config = typeof import('../config')

function load({
  platform = 'web',
  experimental,
  hosted,
}: {
  platform?: 'native' | 'web'
  /** `EXPO_PUBLIC_EXPERIMENTAL_WEB`. */
  experimental?: string
  /** `EXPO_PUBLIC_HOSTED_MINIS`. */
  hosted?: string
}): Config {
  const set = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  set('EXPO_PUBLIC_EXPERIMENTAL_WEB', experimental)
  set('EXPO_PUBLIC_HOSTED_MINIS', hosted)
  let config: Config | undefined
  jest.isolateModules(() => {
    // A fresh copy of react-native, so this platform stays in this load.
    const {Platform}: typeof import('react-native') = require('react-native')
    Platform.OS = platform === 'web' ? 'web' : 'ios'
    config = require('../config')
  })
  return config!
}

afterAll(() => {
  delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  delete process.env.EXPO_PUBLIC_HOSTED_MINIS
})

describe('embedded minis', () => {
  it('are on in the experimental web build when named', () => {
    const config = load({experimental: 'true', hosted: 'journeys, weather'})
    expect(config.JOURNEYS_ENABLED).toBe(true)
    expect(config.WEATHER_ENABLED).toBe(true)
    expect(config.embeddedMiniOf('weather')?.url).toBe(
      'https://weather.mu.social',
    )
  })

  it('are off when not named', () => {
    const config = load({experimental: 'true', hosted: 'unpacked'})
    expect(config.JOURNEYS_ENABLED).toBe(false)
    expect(config.WEATHER_ENABLED).toBe(false)
    expect(config.embeddedMiniOf('journeys')).toBeUndefined()
  })

  it.each([undefined, '', 'false', '1'])(
    'are off without the experimental switch (value: %s)',
    experimental => {
      const config = load({experimental, hosted: 'journeys,weather'})
      expect(config.HOSTED_MINIS_NAMED).toEqual([])
      expect(config.JOURNEYS_ENABLED).toBe(false)
      expect(config.WEATHER_ENABLED).toBe(false)
    },
  )

  it('are off in a native build, whatever is set', () => {
    const config = load({
      platform: 'native',
      experimental: 'true',
      hosted: 'journeys,weather',
    })
    expect(config.JOURNEYS_ENABLED).toBe(false)
    expect(config.WEATHER_ENABLED).toBe(false)
  })

  it('never open an address that is not in the list', () => {
    const config = load({experimental: 'true', hosted: 'journeys'})
    expect(config.embeddedMiniOf('https://example.com')).toBeUndefined()
  })
})

// A module of its own, so that its names are not shared with other tests.
export {}
