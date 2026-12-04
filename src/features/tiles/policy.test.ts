import {QueryClient} from '@tanstack/react-query'

import {
  fetchTilesPaused,
  fetchTilesPolicy,
  parseTilesPolicy,
  rememberedTilesPause,
  TILES_POLICY_REPO,
} from './policy'

// The suite runs as iOS; read the policy as a build with tiles does.
jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
/* The device's storage, as a map. */
const mockStore = new Map<string, unknown>()
jest.mock('#/storage', () => ({
  device: {
    get: ([key]: [string]) => mockStore.get(key),
    set: ([key]: [string], value: unknown) => void mockStore.set(key, value),
    remove: ([key]: [string]) => void mockStore.delete(key),
  },
}))
/* Reading the policy off the network, one answer at a time. */
const mockGetRecord = jest.fn<Promise<unknown>, unknown[]>()
jest.mock('#/lib/lexClient', () => ({
  createServiceClient: () => ({
    call: (...args: unknown[]) => mockGetRecord(...args),
  }),
}))
jest.mock('#/state/session/resolve-pds', () => ({
  resolveDidAndPds: (did: string) =>
    Promise.resolve({did, pds: 'https://pds.test'}),
}))

beforeEach(() => {
  mockStore.clear()
  mockGetRecord.mockReset()
})

describe('parseTilesPolicy', () => {
  it('reads the switch and a trimmed message', () => {
    expect(parseTilesPolicy({enabled: false})).toEqual({enabled: false})
    expect(parseTilesPolicy({enabled: true, message: ''})).toEqual({
      enabled: true,
    })
    expect(
      parseTilesPolicy({
        $type: 'social.mu.tiles.policy',
        enabled: false,
        message: '  Back soon.  ',
        updatedAt: '2026-11-06T12:00:00.000Z',
      }),
    ).toEqual({enabled: false, message: 'Back soon.'})
  })

  it('reads anything malformed as "tiles play"', () => {
    expect(parseTilesPolicy(undefined)).toEqual({enabled: true})
    expect(parseTilesPolicy('no')).toEqual({enabled: true})
    expect(parseTilesPolicy({})).toEqual({enabled: true})
    expect(parseTilesPolicy({enabled: 'false'})).toEqual({enabled: true})
    expect(parseTilesPolicy({enabled: false, message: 42})).toEqual({
      enabled: false,
    })
  })
})

describe('TILES_POLICY_REPO', () => {
  it('is the creator of the trusted-verifier list', () => {
    expect(TILES_POLICY_REPO).toMatch(/^did:/)
  })
})

describe('fetchTilesPolicy', () => {
  const read = (policy: unknown) => () =>
    Promise.resolve(parseTilesPolicy(policy))
  const unreadable = () => Promise.reject(new Error('PDS unreachable'))

  it('goes by the policy it reads, and notes a pause on the device', async () => {
    await expect(fetchTilesPolicy(read({enabled: true}))).resolves.toEqual({
      enabled: true,
    })
    expect(rememberedTilesPause()).toBe(undefined)
    await expect(
      fetchTilesPolicy(read({enabled: false, message: 'Back soon.'})),
    ).resolves.toEqual({enabled: false, message: 'Back soon.'})
    expect(rememberedTilesPause()).toEqual({
      enabled: false,
      message: 'Back soon.',
    })
  })

  it('stays paused when the policy cannot be read and tiles were paused', async () => {
    await fetchTilesPolicy(read({enabled: false}))
    await expect(fetchTilesPolicy(unreadable)).resolves.toEqual({
      enabled: false,
    })
    // And still, the time after: an outage does not wear the pause off.
    await expect(fetchTilesPolicy(unreadable)).resolves.toEqual({
      enabled: false,
    })
  })

  it('forgets the pause once the policy reads as on again', async () => {
    await fetchTilesPolicy(read({enabled: false}))
    await fetchTilesPolicy(read({enabled: true}))
    expect(rememberedTilesPause()).toBe(undefined)
    await expect(fetchTilesPolicy(unreadable)).rejects.toThrow()
  })

  it('has nothing to go by on a device that never read the policy', async () => {
    await expect(fetchTilesPolicy(unreadable)).rejects.toThrow()
  })
})

describe('fetchTilesPaused', () => {
  it('is the policy while paused, and false while tiles play', async () => {
    mockGetRecord.mockResolvedValue({value: {enabled: false, message: 'Off'}})
    await expect(fetchTilesPaused(new QueryClient())).resolves.toEqual({
      enabled: false,
      message: 'Off',
    })
    mockGetRecord.mockResolvedValue({value: {enabled: true}})
    await expect(fetchTilesPaused(new QueryClient())).resolves.toBe(false)
  })

  it('lets tiles play when the policy cannot be read and no pause is remembered', async () => {
    mockGetRecord.mockRejectedValue(new Error('PDS unreachable'))
    await expect(fetchTilesPaused(new QueryClient())).resolves.toBe(false)
  })

  it('keeps tiles paused across a restart with the policy out of reach', async () => {
    mockGetRecord.mockResolvedValue({value: {enabled: false}})
    await fetchTilesPaused(new QueryClient())
    // A new query client: nothing cached, as after a restart.
    mockGetRecord.mockRejectedValue(new Error('PDS unreachable'))
    await expect(fetchTilesPaused(new QueryClient())).resolves.toEqual({
      enabled: false,
    })
  })
})
