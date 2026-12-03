import {
  currentOAuthReturnPath,
  encodeOAuthState,
  isSafeReturnPath,
  parseOAuthState,
  setOAuthReturnPage,
} from '../oauth-return'

const POST = '/profile/showcase.example/post/3mxyjaypl4s2g'

describe('isSafeReturnPath', () => {
  it('takes a path of this site', () => {
    expect(isSafeReturnPath(POST)).toBe(true)
    expect(isSafeReturnPath('/did:plc:abc/app/3mx6h2wjtgq2h')).toBe(true)
  })

  it('refuses anything that could lead elsewhere', () => {
    for (const bad of [
      undefined,
      null,
      42,
      '',
      '/',
      'profile/x',
      '//evil.example/x',
      '/\\evil.example/x',
      'https://evil.example/x',
      'javascript:alert(1)',
      '/a b',
      '/a\nb',
      '/a?next=//evil.example',
      '/a#b',
      '/a\\b',
      `/${'a'.repeat(600)}`,
    ]) {
      expect(isSafeReturnPath(bad)).toBe(false)
    }
  })
})

describe('the OAuth state', () => {
  it('is the bare kind when there is nowhere to return to', () => {
    expect(encodeOAuthState('signup', undefined)).toBe('signup')
    expect(encodeOAuthState(undefined, undefined)).toBeUndefined()
    expect(encodeOAuthState('signup', '//evil.example')).toBe('signup')
  })

  it('carries the path with or without a kind', () => {
    const signup = encodeOAuthState('signup', POST)
    expect(parseOAuthState(signup)).toEqual({kind: 'signup', returnTo: POST})
    const signin = encodeOAuthState(undefined, POST)
    expect(parseOAuthState(signin)).toEqual({kind: undefined, returnTo: POST})
  })

  it('reads the states of flows that carry no path', () => {
    expect(parseOAuthState('signup')).toEqual({kind: 'signup'})
    expect(parseOAuthState('handle-stepup')).toEqual({kind: 'handle-stepup'})
    expect(parseOAuthState(null)).toEqual({})
    expect(parseOAuthState(undefined)).toEqual({})
  })

  it('drops a path it would not have written', () => {
    expect(parseOAuthState('signup#//evil.example/x')).toEqual({
      kind: 'signup',
      returnTo: undefined,
    })
    expect(parseOAuthState('#https://evil.example')).toEqual({
      kind: undefined,
      returnTo: undefined,
    })
  })
})

describe('the page that asked to be returned to', () => {
  const realLocation = Object.getOwnPropertyDescriptor(window, 'location')
  const at = (pathname: string) =>
    Object.defineProperty(window, 'location', {
      value: {pathname},
      configurable: true,
      writable: true,
    })

  afterEach(() => {
    setOAuthReturnPage(undefined)
    if (realLocation) Object.defineProperty(window, 'location', realLocation)
    else delete (window as {location?: unknown}).location
  })

  it('is returned to while the visitor is still on it', () => {
    at(POST)
    setOAuthReturnPage('/post/3mxyjaypl4s2g')
    expect(currentOAuthReturnPath()).toBe(POST)
  })

  it('is returned to at the address it has when the sign-in starts', () => {
    setOAuthReturnPage('/post/3mxyjaypl4s2g')
    at('/profile/did:plc:abc/post/3mxyjaypl4s2g')
    expect(currentOAuthReturnPath()).toBe(
      '/profile/did:plc:abc/post/3mxyjaypl4s2g',
    )
  })

  it('is forgotten once the visitor is elsewhere', () => {
    at(POST)
    setOAuthReturnPage('/post/3mxyjaypl4s2g')
    at('/search')
    expect(currentOAuthReturnPath()).toBeUndefined()
    at('/profile/showcase.example/post/3zzzzzzzzzzzz')
    expect(currentOAuthReturnPath()).toBeUndefined()
  })

  it('can withdraw, and is nothing when no page asked', () => {
    at(POST)
    expect(currentOAuthReturnPath()).toBeUndefined()
    setOAuthReturnPage('/post/3mxyjaypl4s2g')
    setOAuthReturnPage(undefined)
    expect(currentOAuthReturnPath()).toBeUndefined()
  })
})
