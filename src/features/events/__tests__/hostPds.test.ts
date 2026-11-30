import {getSafeDidDocumentUrl, HostPdsError, resolveHostPds} from '../hostPds'

const mockFetch = jest.fn<Promise<Response>, [string, RequestInit]>()
const mockResolveDid = jest.fn()

jest.mock('expo/fetch', () => ({
  fetch: (url: string, init: RequestInit) => mockFetch(url, init),
}))
jest.mock('#/state/session/clients', () => ({
  getPublicAppviewClient: () => ({
    call: (...args: unknown[]) => mockResolveDid(...args),
  }),
}))

const PLC = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'

function didDoc(did: string, serviceEndpoint: unknown) {
  return {
    id: did,
    alsoKnownAs: ['at://alice.test'],
    service: [
      {id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint},
    ],
  }
}

function respond(body: unknown) {
  mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(body)))
}

beforeEach(() => {
  mockFetch.mockReset()
  mockResolveDid.mockReset()
})

describe('getSafeDidDocumentUrl', () => {
  it('reads did:plc from the PLC directory', () => {
    expect(getSafeDidDocumentUrl(PLC)).toBe(`https://plc.directory/${PLC}`)
  })

  it('reads did:web from the host’s well-known path', () => {
    expect(getSafeDidDocumentUrl('did:web:example.com')).toBe(
      'https://example.com/.well-known/did.json',
    )
  })

  it.each([
    'did:web:localhost%3A2583',
    'did:web:127.0.0.1',
    'did:web:169.254.169.254',
    'did:web:example.com:user:alice',
    'did:web:example.com%3A8443',
    'did:web:printer.local',
    'did:plc:short',
    'did:key:z6Mk',
  ])('won’t resolve %p', did => {
    expect(getSafeDidDocumentUrl(did)).toBeUndefined()
  })
})

describe('resolveHostPds', () => {
  it('returns the PDS endpoint without resolving the handle', async () => {
    respond(didDoc(PLC, 'https://pds.example.com/'))
    await expect(resolveHostPds(PLC)).resolves.toBe('https://pds.example.com')
    // One request: the DID document. alsoKnownAs isn't checked.
    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockFetch.mock.calls[0][1]).toMatchObject({redirect: 'error'})
  })

  it.each([
    'http://127.0.0.1:8080',
    'http://169.254.169.254/latest',
    'https://192.168.1.1',
    'file:///etc/passwd',
    'https://pds.local',
    'https://pds.example.com?x=1',
    undefined,
  ])('refuses a PDS endpoint of %p', async endpoint => {
    respond(didDoc(PLC, endpoint))
    await expect(resolveHostPds(PLC)).rejects.toBeInstanceOf(HostPdsError)
  })

  it('refuses a document for another DID', async () => {
    respond(didDoc('did:plc:someoneelse', 'https://pds.example.com'))
    await expect(resolveHostPds(PLC)).rejects.toBeInstanceOf(HostPdsError)
  })

  it('makes no request for a DID it won’t resolve', async () => {
    await expect(
      resolveHostPds('did:web:localhost%3A2583'),
    ).rejects.toBeInstanceOf(HostPdsError)
    expect(mockFetch).not.toHaveBeenCalled()
    expect(mockResolveDid).not.toHaveBeenCalled()
  })

  it('asks the AppView for a did:web document the browser can’t read', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    mockResolveDid.mockResolvedValueOnce({
      didDoc: didDoc('did:web:example.com', 'https://pds.example.com'),
    })
    await expect(resolveHostPds('did:web:example.com')).resolves.toBe(
      'https://pds.example.com',
    )
  })
})
