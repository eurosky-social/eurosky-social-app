import {afterEach, describe, expect, it, jest} from '@jest/globals'

const originalFlag = process.env.EXPO_PUBLIC_ENABLE_TOPICS
const originalUrl = process.env.EXPO_PUBLIC_TOPICS_URL

afterEach(() => {
  for (const [name, value] of [
    ['EXPO_PUBLIC_ENABLE_TOPICS', originalFlag],
    ['EXPO_PUBLIC_TOPICS_URL', originalUrl],
  ] as const) {
    if (value === undefined) {
      delete process.env[name]
    } else {
      process.env[name] = value
    }
  }
})

function loadConfig(): typeof import('../config') {
  let config: typeof import('../config') | undefined
  jest.isolateModules(() => {
    config = require('../config')
  })
  return config!
}

describe('topics build switch', () => {
  it.each([undefined, '', 'false', '1', 'TRUE', 'true'])(
    'is only on for an explicit true (value: %s)',
    value => {
      if (value === undefined) {
        delete process.env.EXPO_PUBLIC_ENABLE_TOPICS
      } else {
        process.env.EXPO_PUBLIC_ENABLE_TOPICS = value
      }
      expect(loadConfig().TOPICS_ENABLED).toBe(value === 'true')
    },
  )
})

describe('topics service address', () => {
  it("is Eurosky's unless the build names another", () => {
    delete process.env.EXPO_PUBLIC_TOPICS_URL
    expect(loadConfig().TOPICS_SERVICE_URL).toBe('https://topics.eurosky.tech')
    process.env.EXPO_PUBLIC_TOPICS_URL = 'http://127.0.0.1:3000'
    expect(loadConfig().TOPICS_SERVICE_URL).toBe('http://127.0.0.1:3000')
  })
})
