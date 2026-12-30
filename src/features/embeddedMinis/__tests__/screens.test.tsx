import {i18n} from '@lingui/core'
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native'
import {createNativeStackNavigator} from '@react-navigation/native-stack'
import {render} from '@testing-library/react-native'

jest.mock('../EmbeddedMiniScreen', () => ({
  JourneysScreen: () => null,
  WeatherScreen: () => null,
}))

function Home() {
  return null
}

type Built = {
  routeNames: string[]
  journeysPath: unknown
  weatherPath: unknown
}

/**
 * Mounts a real stack with the embedded minis' screens and a home screen,
 * as a build with these settings would, and reads back what the navigator
 * registered and what the router knows.
 */
function build({
  experimental,
  hosted,
}: {
  experimental?: string
  hosted?: string
}): Built {
  const set = (name: string, value?: string) => {
    if (value === undefined) delete process.env[name]
    else process.env[name] = value
  }
  set('EXPO_PUBLIC_EXPERIMENTAL_WEB', experimental)
  set('EXPO_PUBLIC_HOSTED_MINIS', hosted)
  let screens!: typeof import('../screens')
  let routes!: typeof import('#/routes')
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({IS_WEB: true, IS_NATIVE: false}))
    // A fresh copy of react-native, so the web stays in this load.
    const {Platform}: typeof import('react-native') = require('react-native')
    Platform.OS = 'web'
    screens = require('../screens')
    routes = require('#/routes')
  })
  const Stack = createNativeStackNavigator()
  const ref = createNavigationContainerRef()
  render(
    <NavigationContainer ref={ref}>
      <Stack.Navigator>
        <Stack.Screen name="Home" component={Home} />
        {screens.embeddedMiniScreens(Stack, page => i18n._(page))}
      </Stack.Navigator>
    </NavigationContainer>,
  )
  return {
    routeNames: ref.getRootState().routeNames,
    journeysPath: routes.router.matchPath('/journeys')[0],
    weatherPath: routes.router.matchPath('/weather')[0],
  }
}

beforeAll(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

afterAll(() => {
  delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  delete process.env.EXPO_PUBLIC_HOSTED_MINIS
})

describe('the embedded minis in the navigator', () => {
  it('are registered, with their paths, in the experimental web build', () => {
    expect(build({experimental: 'true', hosted: 'journeys,weather'})).toEqual({
      routeNames: ['Home', 'Journeys', 'Weather'],
      journeysPath: 'Journeys',
      weatherPath: 'Weather',
    })
  })

  it('register only those named', () => {
    const built = build({experimental: 'true', hosted: 'weather'})
    expect(built.routeNames).toEqual(['Home', 'Weather'])
    expect(built.journeysPath).not.toBe('Journeys')
  })

  it('are not registered at all in a standard build', () => {
    const built = build({hosted: 'journeys,weather'})
    expect(built.routeNames).toEqual(['Home'])
    expect(built.journeysPath).not.toBe('Journeys')
    expect(built.weatherPath).not.toBe('Weather')
  })
})
