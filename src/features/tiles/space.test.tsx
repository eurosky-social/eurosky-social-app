import {renderHook} from '@testing-library/react-native'

import {isTileForbidden, useTileViewer} from './space'

type Account = {did: string; isOauthSession?: boolean}
let mockAccount: Account | undefined
let mockPdsClient: {agent: {did?: string; fetchHandler: jest.Mock}} | null

jest.mock('#/state/session', () => ({
  useSession: () => ({currentAccount: mockAccount}),
  useMaybePdsClient: () => mockPdsClient,
}))

const client = (did: string) => ({
  agent: {did, fetchHandler: jest.fn(() => Promise.resolve(new Response()))},
})

beforeEach(() => {
  mockAccount = undefined
  mockPdsClient = null
})

describe('useTileViewer', () => {
  it('is nobody when signed out', () => {
    const {result} = renderHook(() => useTileViewer())
    expect(result.current).toEqual({kind: 'signed-out'})
  })

  /*
   * A session made with a password is granted nothing in spaces. It is not
   * handed to the loader at all, so the viewer is let in where anyone is.
   */
  it('hands over no session for an account signed in with a password', () => {
    mockAccount = {did: 'did:plc:me'}
    mockPdsClient = client('did:plc:me')
    const {result} = renderHook(() => useTileViewer())
    expect(result.current).toEqual({kind: 'app-password'})
    expect(result.current).not.toHaveProperty('session')
  })

  it('hands over the session of an account signed in through its provider', async () => {
    mockAccount = {did: 'did:plc:me', isOauthSession: true}
    mockPdsClient = client('did:plc:me')
    const {result} = renderHook(() => useTileViewer())
    const viewer = result.current
    if (viewer.kind !== 'oauth') throw new Error('not an OAuth viewer')
    expect(viewer.session.did).toBe('did:plc:me')
    // What the loader asks goes to the account's own PDS, as the account.
    const path = '/xrpc/com.atproto.space.getDelegationToken?space=x'
    await viewer.session.fetchHandler(path)
    expect(mockPdsClient.agent.fetchHandler).toHaveBeenCalledWith(path, {})
  })

  it('is the same viewer for the same session, and another for the next', () => {
    mockAccount = {did: 'did:plc:me', isOauthSession: true}
    mockPdsClient = client('did:plc:me')
    const {result, rerender} = renderHook(() => useTileViewer())
    const first = result.current
    rerender({})
    expect(result.current).toBe(first)
    // Another account signs in: credentials are kept by viewer.
    mockAccount = {did: 'did:plc:other', isOauthSession: true}
    mockPdsClient = client('did:plc:other')
    rerender({})
    expect(result.current).not.toBe(first)
    expect(result.current).toMatchObject({session: {did: 'did:plc:other'}})
  })
})

describe('isTileForbidden', () => {
  it('goes by the code of the error, whatever made it', () => {
    expect(
      isTileForbidden(Object.assign(new Error('no'), {code: 'forbidden'})),
    ).toBe(true)
    expect(isTileForbidden({code: 'forbidden'})).toBe(true)
    expect(
      isTileForbidden(Object.assign(new Error('no'), {code: 'not-found'})),
    ).toBe(false)
    expect(isTileForbidden(new Error('forbidden'))).toBe(false)
    expect(isTileForbidden('forbidden')).toBe(false)
    expect(isTileForbidden(undefined)).toBe(false)
  })
})
