import {
  forgetTilePds,
  isTilePdsDown,
  readFromPds,
  resolveTilePds,
  resolveTileRepo,
  TileRepoGoneError,
} from './pds'

const mockEndpoint = jest.fn()
const mockResolveDidAndPds = jest.fn()
class MockDidNotFoundError extends Error {}
jest.mock('#/state/session/identity-resolver', () => ({
  // Read when it is used: this runs before the class above exists.
  get DidNotFoundError() {
    return MockDidNotFoundError
  },
  resolveDidServiceEndpoint: (args: {did: string}) => mockEndpoint(args.did),
}))
jest.mock('#/state/session/resolve-pds', () => ({
  resolveDidAndPds: (actor: string) => mockResolveDidAndPds(actor),
}))

const ALICE = 'did:plc:alice'

beforeEach(() => {
  forgetTilePds()
  mockEndpoint.mockReset()
  mockResolveDidAndPds.mockReset()
  mockEndpoint.mockImplementation((did: string) =>
    Promise.resolve(`https://pds.test/${did}`),
  )
})

describe('resolveTilePds', () => {
  it('asks once for a DID, however many want it at the same moment', async () => {
    const all = await Promise.all([
      resolveTilePds(ALICE),
      resolveTilePds(ALICE),
      resolveTilePds('did:plc:bob'),
    ])
    expect(all).toEqual([
      `https://pds.test/${ALICE}`,
      `https://pds.test/${ALICE}`,
      'https://pds.test/did:plc:bob',
    ])
    expect(mockEndpoint).toHaveBeenCalledTimes(2)
    await resolveTilePds(ALICE)
    expect(mockEndpoint).toHaveBeenCalledTimes(2)
  })

  it('asks again once the answer is a few minutes old', async () => {
    await resolveTilePds(ALICE, 0)
    await resolveTilePds(ALICE, 4 * 60e3)
    expect(mockEndpoint).toHaveBeenCalledTimes(1)
    await resolveTilePds(ALICE, 6 * 60e3)
    expect(mockEndpoint).toHaveBeenCalledTimes(2)
  })

  it('does not remember a lookup that failed', async () => {
    mockEndpoint.mockRejectedValueOnce(new Error('offline'))
    await expect(resolveTilePds(ALICE)).rejects.toThrow('offline')
    await expect(resolveTilePds(ALICE)).resolves.toBe(
      `https://pds.test/${ALICE}`,
    )
  })

  it('says the repo is gone for a DID whose document names no PDS', async () => {
    mockEndpoint.mockResolvedValueOnce(undefined)
    await expect(resolveTilePds(ALICE)).rejects.toThrow(TileRepoGoneError)
  })

  it('says the repo is gone for a DID the directory no longer has', async () => {
    mockEndpoint.mockRejectedValueOnce(new MockDidNotFoundError())
    await expect(resolveTilePds(ALICE)).rejects.toThrow(TileRepoGoneError)
  })

  it('passes on a directory that could not be asked as it is', async () => {
    const offline = new Error('offline')
    mockEndpoint.mockRejectedValueOnce(offline)
    await expect(resolveTilePds(ALICE)).rejects.toBe(offline)
  })
})

describe('resolveTileRepo', () => {
  it('goes by the DID document alone for a DID, and by the general resolver for a handle', async () => {
    expect(await resolveTileRepo(ALICE)).toEqual({
      did: ALICE,
      pds: `https://pds.test/${ALICE}`,
    })
    expect(mockResolveDidAndPds).not.toHaveBeenCalled()

    mockResolveDidAndPds.mockResolvedValue({did: ALICE, pds: 'https://x.test'})
    expect(await resolveTileRepo('alice.test')).toEqual({
      did: ALICE,
      pds: 'https://x.test',
    })
    expect(mockResolveDidAndPds).toHaveBeenCalledWith('alice.test')
  })
})

describe('isTilePdsDown', () => {
  const PDS = `https://pds.test/${ALICE}`
  const OTHER = 'https://pds.test/did:plc:bob'
  const never = () => new Promise<never>(() => {})
  const offline = (ms: number) => () =>
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('offline')), ms),
    )

  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  it('says so of one that leaves a read unanswered while another answers', async () => {
    void readFromPds(PDS, never)
    await jest.advanceTimersByTimeAsync(1e3)
    await readFromPds(OTHER, () => Promise.resolve('record'))
    expect(await isTilePdsDown(ALICE)).toBe(false)
    await jest.advanceTimersByTimeAsync(2e3)
    expect(await isTilePdsDown(ALICE)).toBe(true)
    expect(await isTilePdsDown('did:plc:bob')).toBe(false)
  })

  it('remembers a read that failed for a couple of minutes', async () => {
    const failed = readFromPds(PDS, offline(1e3)).catch(() => {})
    await jest.advanceTimersByTimeAsync(500)
    await readFromPds(OTHER, () => Promise.resolve('record'))
    await jest.advanceTimersByTimeAsync(500)
    await failed
    expect(await isTilePdsDown(ALICE)).toBe(true)
    await jest.advanceTimersByTimeAsync(2 * 60e3)
    expect(await isTilePdsDown(ALICE)).toBe(false)
  })

  it('says it of none when there is no network', async () => {
    const all = [PDS, OTHER].map(pds =>
      readFromPds(pds, offline(5e3)).catch(() => {}),
    )
    await jest.advanceTimersByTimeAsync(3e3)
    expect(await isTilePdsDown(ALICE)).toBe(false)
    await jest.advanceTimersByTimeAsync(2e3)
    await Promise.all(all)
    expect(await isTilePdsDown(ALICE)).toBe(false)
  })

  it('takes it back once the PDS answers', async () => {
    const failed = readFromPds(PDS, offline(1e3)).catch(() => {})
    await jest.advanceTimersByTimeAsync(500)
    await readFromPds(OTHER, () => Promise.resolve('record'))
    await jest.advanceTimersByTimeAsync(500)
    await failed
    await readFromPds(PDS, () => Promise.resolve('record'))
    expect(await isTilePdsDown(ALICE)).toBe(false)
  })

  it('does not take a PDS that answers one read for down while another of its reads is slow', async () => {
    void readFromPds(PDS, never)
    await jest.advanceTimersByTimeAsync(1e3)
    await readFromPds(OTHER, () => Promise.resolve('record'))
    await readFromPds(PDS, () => Promise.resolve('record'))
    await jest.advanceTimersByTimeAsync(3e3)
    expect(await isTilePdsDown(ALICE)).toBe(false)
  })

  it('keeps waiting on a read that is still out when another to the same PDS ends', async () => {
    void readFromPds(PDS, never)
    await jest.advanceTimersByTimeAsync(500)
    const failed = readFromPds(PDS, offline(100)).catch(() => {})
    await jest.advanceTimersByTimeAsync(100)
    await failed
    await readFromPds(OTHER, () => Promise.resolve('record'))
    await jest.advanceTimersByTimeAsync(3e3)
    // The first read is still unanswered, while another PDS answers.
    expect(await isTilePdsDown(ALICE)).toBe(true)
  })

  it('does not mark a PDS down for a failed read when it answered another', async () => {
    const failed = readFromPds(PDS, offline(1e3)).catch(() => {})
    await jest.advanceTimersByTimeAsync(500)
    await readFromPds(OTHER, () => Promise.resolve('record'))
    await readFromPds(PDS, () => Promise.resolve('record'))
    await jest.advanceTimersByTimeAsync(500)
    await failed
    expect(await isTilePdsDown(ALICE)).toBe(false)
  })
})
