import {
  createSafeFetch,
  isPublicHostname,
  toSafeServiceUrl,
  toSafeUrl,
} from '../safeFetch'

describe('isPublicHostname', () => {
  it.each(['example.com', 'pds.example.co.uk', 'xn--bcher-kva.example'])(
    'accepts %p',
    host => {
      expect(isPublicHostname(host)).toBe(true)
    },
  )

  it.each([
    'localhost',
    'foo.localhost',
    'printer.local',
    'db.internal',
    'example.test',
    'intranet',
    '127.0.0.1',
    '169.254.169.254',
    '10.0.0.1',
    '192.168.1.1',
    '[::1]',
    '[fd00::1]',
    '1.2.3.4.5',
    '',
  ])('rejects %p', host => {
    expect(isPublicHostname(host)).toBe(false)
  })
})

describe('toSafeUrl', () => {
  it('accepts public https URLs', () => {
    expect(toSafeUrl('https://pds.example.com/xrpc/x?y=1')?.href).toBe(
      'https://pds.example.com/xrpc/x?y=1',
    )
  })

  it.each([
    'http://pds.example.com',
    'file:///etc/passwd',
    'ftp://pds.example.com',
    'https://127.0.0.1:8080',
    'https://0x7f.1',
    'https://2130706433',
    'https://localhost',
    'https://[::1]/',
    'https://user:pass@pds.example.com',
    'https://pds.example.com:8443',
    'not a url',
  ])('rejects %p', url => {
    expect(toSafeUrl(url)).toBeUndefined()
  })
})

describe('toSafeServiceUrl', () => {
  it('normalises the endpoint', () => {
    expect(toSafeServiceUrl('https://PDS.example.com/')).toBe(
      'https://pds.example.com',
    )
  })

  it.each([
    'https://pds.example.com/?x=1',
    'https://pds.example.com/#x',
    'http://169.254.169.254/latest',
    42,
    undefined,
  ])('rejects %p', value => {
    expect(toSafeServiceUrl(value)).toBeUndefined()
  })
})

describe('createSafeFetch', () => {
  function setup(
    respond: (url: string, init: RequestInit) => Promise<Response>,
    options: {timeoutMs?: number; maxBytes?: number} = {},
  ) {
    const fetch = jest.fn(respond)
    return {fetch, safeFetch: createSafeFetch({...options, fetch})}
  }

  it('fetches without following redirects or sending cookies', async () => {
    const {fetch, safeFetch} = setup(() =>
      Promise.resolve(new Response('{"ok":true}')),
    )
    const res = await safeFetch('https://pds.example.com/xrpc/x')
    expect(await res.json()).toEqual({ok: true})
    expect(fetch.mock.calls[0][1]).toMatchObject({
      redirect: 'error',
      credentials: 'omit',
    })
  })

  it('refuses unsafe URLs without a request', async () => {
    const {fetch, safeFetch} = setup(() => Promise.resolve(new Response('')))
    await expect(safeFetch('http://127.0.0.1:2583/')).rejects.toMatchObject({
      reason: 'unsafe_url',
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('refuses a body over the cap, declared or streamed', async () => {
    const declared = setup(
      () =>
        Promise.resolve(
          new Response('x', {headers: {'content-length': '1000'}}),
        ),
      {maxBytes: 10},
    )
    await expect(
      declared.safeFetch('https://pds.example.com/'),
    ).rejects.toMatchObject({reason: 'too_large'})

    const streamed = setup(
      () => Promise.resolve(new Response('x'.repeat(11))),
      {
        maxBytes: 10,
      },
    )
    await expect(
      streamed.safeFetch('https://pds.example.com/'),
    ).rejects.toMatchObject({reason: 'too_large'})
  })

  it('times out a host that never answers', async () => {
    const {safeFetch} = setup(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          )
        }),
      {timeoutMs: 20},
    )
    await expect(safeFetch('https://pds.example.com/')).rejects.toMatchObject({
      reason: 'timeout',
    })
  })

  it('aborts with the caller’s signal', async () => {
    const {safeFetch} = setup(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new Error('aborted')),
          )
        }),
    )
    const controller = new AbortController()
    const request = safeFetch('https://pds.example.com/', {
      signal: controller.signal,
    })
    controller.abort()
    await expect(request).rejects.toThrow('aborted')
  })
})

describe('createSafeFetch on React Native', () => {
  // React Native's Response, which reads a byte body as Latin-1.
  // whatwg-fetch ships no types.
  const {Response: NativeResponse} = require('whatwg-fetch') as {
    Response: typeof Response
  }
  const BrowserResponse = globalThis.Response
  const text = 'Café ☕ 東京 🎉'

  beforeAll(() => {
    globalThis.Response = NativeResponse
  })
  afterAll(() => {
    globalThis.Response = BrowserResponse
  })

  function setup() {
    const body = new TextEncoder().encode(JSON.stringify({name: text}))
    return createSafeFetch({
      // A byte stream, as the platform fetch hands it over.
      fetch: () =>
        Promise.resolve(
          new BrowserResponse(body, {
            headers: {'content-type': 'application/json'},
          }),
        ),
    })
  }

  it('keeps accents, emoji and CJK in .json()', async () => {
    const res = await setup()('https://pds.example.com/')
    expect(res).toBeInstanceOf(NativeResponse)
    expect(await res.json()).toEqual({name: text})
  })

  it('keeps them in .text()', async () => {
    const res = await setup()('https://pds.example.com/')
    expect(await res.text()).toBe(JSON.stringify({name: text}))
  })
})
