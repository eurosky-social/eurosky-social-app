import {afterEach, describe, expect, it, jest} from '@jest/globals'

const originalFlag = process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB

afterEach(() => {
  if (originalFlag === undefined) {
    delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  } else {
    process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB = originalFlag
  }
})

function load(value: string | undefined, isWeb: boolean): boolean {
  if (value === undefined) delete process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB
  else process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB = value
  let config: typeof import('#/features/experimentalWeb/config') | undefined
  jest.isolateModules(() => {
    jest.doMock('#/env', () => ({IS_WEB: isWeb}))
    config = require('#/features/experimentalWeb/config')
  })
  return config!.EXPERIMENTAL_WEB_ENABLED
}

describe('experimental web build switch', () => {
  it.each([undefined, '', 'false', '1', 'TRUE', 'true'])(
    'is only on for an explicit true on the web (value: %s)',
    value => {
      expect(load(value, true)).toBe(value === 'true')
    },
  )

  it('is never on in a native build', () => {
    expect(load('true', false)).toBe(false)
  })
})
