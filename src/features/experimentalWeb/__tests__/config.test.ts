import {afterEach, describe, expect, it, jest} from '@jest/globals'

const originalFlag = process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB

afterEach(() => {
  if (originalFlag === undefined) {
    delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  } else {
    process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB = originalFlag
  }
})

function load(
  value: string | undefined,
  os: 'web' | 'ios' | 'android',
): boolean {
  if (value === undefined) delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  else process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB = value
  let config: typeof import('#/features/experimentalWeb/config') | undefined
  jest.isolateModules(() => {
    // A fresh copy of react-native, so this platform stays in this load.
    const {Platform}: typeof import('react-native') = require('react-native')
    Platform.OS = os
    config = require('#/features/experimentalWeb/config')
  })
  return config!.EXPERIMENTAL_WEB_ENABLED
}

describe('experimental web build switch', () => {
  it.each([undefined, '', 'false', '1', 'TRUE', 'true'])(
    'is only on for an explicit true on the web (value: %s)',
    value => {
      expect(load(value, 'web')).toBe(value === 'true')
    },
  )

  it.each(['ios', 'android'] as const)(
    'is never on in a native build (%s)',
    os => {
      expect(load('true', os)).toBe(false)
    },
  )
})
