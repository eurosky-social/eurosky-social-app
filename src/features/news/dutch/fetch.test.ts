import {type Client} from '@atproto/lex'
import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals'

import {DutchTimeoutError} from './errors'
import {fetchDutchApi} from './queries'

jest.mock('#/state/session', () => ({
  useMaybePdsClient: () => undefined,
}))
jest.mock('./config', () => ({
  DUTCH_API_URL: 'https://news.test',
  DUTCH_API_SERVICE_DID: 'did:web:news.test',
  DUTCH_API_LXM: undefined,
  DUTCH_WORLD_SCOPE: 'all',
  IS_DUTCH_API_CONFIGURED: true,
  buildDutchApiUrl: (path: string) => `https://news.test${path}`,
}))

const client = {
  call: () => Promise.resolve({token: 'not-a-jwt'}),
} as unknown as Client

const realFetch = global.fetch
let signals: AbortSignal[] = []

/** An answer whose headers arrive at once and whose body is `body`. */
function answerWith(body: () => Promise<unknown>) {
  return jest.fn((_url: string, init?: RequestInit) => {
    if (init?.signal) signals.push(init.signal)
    return Promise.resolve({
      ok: true,
      status: 200,
      type: 'basic',
      headers: new Headers({'content-type': 'application/json'}),
      json: body,
    } as unknown as Response)
  })
}

beforeEach(() => {
  signals = []
})
afterEach(() => {
  global.fetch = realFetch
})

describe('fetchDutchApi', () => {
  it('fails when the body takes longer than the limit, and cancels the request', async () => {
    global.fetch = answerWith(
      () => new Promise(() => {}),
    ) as unknown as typeof fetch
    await expect(
      fetchDutchApi(client, 'https://news.test/api/threads', {timeoutMs: 50}),
    ).rejects.toBeInstanceOf(DutchTimeoutError)
    expect(signals).toHaveLength(1)
    expect(signals[0].aborted).toBe(true)
  })

  it('answers when the whole read is inside the limit', async () => {
    global.fetch = answerWith(() =>
      Promise.resolve({threads: []}),
    ) as unknown as typeof fetch
    await expect(
      fetchDutchApi(client, 'https://news.test/api/threads', {timeoutMs: 500}),
    ).resolves.toEqual({threads: []})
    expect(signals[0].aborted).toBe(false)
  })
})
