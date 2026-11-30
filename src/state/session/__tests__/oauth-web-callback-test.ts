import {tryFinishWebOAuthSignIn} from '../oauth-web-callback'
import {getWebOAuthClient} from '../oauth-web-client'

jest.mock('../oauth-web-client', () => ({
  OAUTH_SIGNUP_STATE: 'signup',
  OAUTH_HANDLE_STEPUP_STATE: 'handle-stepup',
  getWebOAuthClient: jest.fn(),
}))

const POST = '/profile/showcase.example/post/3mxyjaypl4s2g'
const session = {sub: 'did:plc:abc'}

/** The page as the provider sends the visitor back to it: the site root. */
function arriveWith(state: string | null) {
  const replaceState = jest.fn()
  Object.defineProperty(window, 'location', {
    value: {pathname: '/', search: '', hash: '#state=xyz&code=123'},
    configurable: true,
    writable: true,
  })
  Object.defineProperty(window, 'history', {
    value: {replaceState},
    configurable: true,
    writable: true,
  })
  jest.mocked(getWebOAuthClient).mockReturnValue({
    init: jest.fn().mockResolvedValue({session, state}),
  } as unknown as ReturnType<typeof getWebOAuthClient>)
  return replaceState
}

describe('finishing a web OAuth sign-in', () => {
  const real = {
    location: Object.getOwnPropertyDescriptor(window, 'location'),
    history: Object.getOwnPropertyDescriptor(window, 'history'),
  }
  afterEach(() => {
    for (const key of ['location', 'history'] as const) {
      const descriptor = real[key]
      if (descriptor) Object.defineProperty(window, key, descriptor)
      else delete (window as unknown as Record<string, unknown>)[key]
    }
  })

  it('stays on the home page when no page asked to be returned to', async () => {
    const replaceState = arriveWith(null)
    const login = jest.fn()
    const startOnboarding = jest.fn()
    expect(await tryFinishWebOAuthSignIn(login, startOnboarding)).toBe(true)
    expect(login).toHaveBeenCalledTimes(1)
    expect(startOnboarding).not.toHaveBeenCalled()
    expect(replaceState).toHaveBeenCalledWith(null, '', '/')
  })

  it('returns someone who signed in to the page they signed in from', async () => {
    const replaceState = arriveWith(`#${POST}`)
    const startOnboarding = jest.fn()
    await tryFinishWebOAuthSignIn(jest.fn(), startOnboarding)
    expect(startOnboarding).not.toHaveBeenCalled()
    expect(replaceState).toHaveBeenCalledWith(null, '', POST)
  })

  it('onboards a new account, then has it on the page it came from', async () => {
    const replaceState = arriveWith(`signup#${POST}`)
    const startOnboarding = jest.fn()
    await tryFinishWebOAuthSignIn(jest.fn(), startOnboarding)
    expect(startOnboarding).toHaveBeenCalledTimes(1)
    expect(replaceState).toHaveBeenCalledWith(null, '', POST)
  })

  it('still onboards a new account that came from nowhere in particular', async () => {
    const replaceState = arriveWith('signup')
    const startOnboarding = jest.fn()
    await tryFinishWebOAuthSignIn(jest.fn(), startOnboarding)
    expect(startOnboarding).toHaveBeenCalledTimes(1)
    expect(replaceState).toHaveBeenCalledWith(null, '', '/')
  })

  it('goes nowhere a state it did not write points to', async () => {
    const replaceState = arriveWith('signup#//evil.example/x')
    await tryFinishWebOAuthSignIn(jest.fn(), jest.fn())
    expect(replaceState).toHaveBeenCalledWith(null, '', '/')
  })

  it('leaves a handle step-up going to account settings', async () => {
    const replaceState = arriveWith('handle-stepup')
    await tryFinishWebOAuthSignIn(jest.fn(), jest.fn())
    expect(replaceState).toHaveBeenCalledWith(null, '', '/settings/account')
  })
})
