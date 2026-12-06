import {beforeEach, describe, expect, it, jest} from '@jest/globals'

import {type SessionAccount} from '../types'

const mockRestore = jest.fn<(sub: string) => Promise<unknown>>()
const mockPdsCall = jest.fn<(...args: unknown[]) => Promise<unknown>>()
const mockClearCaches = jest.fn()

jest.mock('../oauth-web-client', () => ({
  getWebOAuthClient: () => ({restore: mockRestore}),
}))
jest.mock('../oauthBrowserBackend', () => ({
  clearPersistentMetadataCaches: mockClearCaches,
}))
jest.mock('../session-core', () => ({
  buildClientSurfaces: () => ({
    pdsClient: {call: mockPdsCall},
    appviewClient: {},
  }),
}))
jest.mock('../moderation', () => ({configureModerationForAccount: jest.fn()}))
jest.mock('#/ageAssurance/data', () => ({
  prefetchAgeAssuranceServerData: jest.fn(() => Promise.resolve()),
}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))

const DID = 'did:plc:alice'

const session = {
  did: DID,
  serverMetadata: {issuer: 'https://bsky.social'},
  getTokenInfo: jest.fn(() =>
    Promise.resolve({aud: 'https://pds.example.com'}),
  ),
}

const storedAccount: SessionAccount = {
  service: 'https://bsky.social/',
  did: DID,
  handle: 'alice.example.com',
  email: 'alice@example.com',
  emailConfirmed: true,
  pdsUrl: 'https://old-pds.example.com',
  isOauthSession: true,
}

function load() {
  return require('../oauth-agent') as typeof import('../oauth-agent')
}

describe('resumeOAuthSessionBundle', () => {
  beforeEach(() => {
    mockRestore.mockReset()
    mockPdsCall.mockReset()
    mockClearCaches.mockReset()
  })

  it('resumes from the stored account without calling getSession', async () => {
    mockRestore.mockResolvedValue(session)
    const {account} = await load().resumeOAuthSessionBundle(storedAccount)

    expect(mockPdsCall).not.toHaveBeenCalled()
    expect(account).toMatchObject({
      did: DID,
      handle: 'alice.example.com',
      email: 'alice@example.com',
      pdsUrl: 'https://pds.example.com',
      isOauthSession: true,
    })
  })

  it('clears persisted metadata when the restore fails', async () => {
    mockRestore.mockRejectedValue(new Error('boom'))

    await expect(
      load().resumeOAuthSessionBundle(storedAccount),
    ).rejects.toThrow('boom')
    expect(mockClearCaches).toHaveBeenCalled()
  })
})

describe('createOAuthSessionBundle', () => {
  it('fetches the account from the PDS for a new session', async () => {
    mockPdsCall.mockResolvedValue({handle: 'alice.example.com'})
    const {account} = await load().createOAuthSessionBundle(session as never)

    expect(mockPdsCall).toHaveBeenCalledTimes(1)
    expect(account.handle).toBe('alice.example.com')
  })
})
