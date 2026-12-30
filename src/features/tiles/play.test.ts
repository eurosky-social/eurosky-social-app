import {type Client} from '@atproto/lex'
import {type QueryClient} from '@tanstack/react-query'

import {
  playTile,
  TILE_CHECKS_TIMEOUT_MS,
  TileChecksTimeoutError,
  tileMayPlay,
} from './play'

const mockPaused = jest.fn<Promise<unknown>, unknown[]>()
const mockTrusted = jest.fn<Promise<boolean>, unknown[]>()
const mockOrder: string[] = []

jest.mock('#/logger', () => ({logger: {warn: jest.fn()}}))
jest.mock('#/state/session', () => ({}))
jest.mock('#/components/Toast', () => ({}))
jest.mock('./policy', () => ({
  fetchTilesPaused: (...args: unknown[]) => {
    mockOrder.push('paused?')
    return mockPaused(...args)
  },
}))
jest.mock('./author', () => ({
  fetchIsTrustedTile: (...args: unknown[]) => {
    mockOrder.push('trusted?')
    return mockTrusted(...args)
  },
}))

const TILE = {uri: 'at://did:plc:author/ing.dasl.masl/minesweeper'} as const
const qc = {} as QueryClient
const client = {} as Client

beforeEach(() => {
  mockOrder.length = 0
  mockPaused.mockReset().mockResolvedValue(false)
  mockTrusted.mockReset().mockResolvedValue(true)
})

describe('tileMayPlay', () => {
  it('lets a tile by a verified author play while tiles are on', async () => {
    await expect(tileMayPlay(qc, client, TILE)).resolves.toBe(undefined)
    expect(mockOrder).toEqual(['paused?', 'trusted?'])
  })

  it('asks for the verdict on the author afresh', async () => {
    await tileMayPlay(qc, client, TILE)
    expect(mockTrusted).toHaveBeenCalledWith(qc, client, TILE, {fresh: true})
  })

  it('refuses while tiles are paused, without asking about the author', async () => {
    mockPaused.mockResolvedValue({enabled: false})
    await expect(tileMayPlay(qc, client, TILE)).resolves.toBe('paused')
    expect(mockOrder).toEqual(['paused?'])
  })

  it('refuses a tile whose author is not verified', async () => {
    mockTrusted.mockResolvedValue(false)
    await expect(tileMayPlay(qc, client, TILE)).resolves.toBe('untrusted')
  })
})

describe('playTile', () => {
  const load = jest.fn(() => {
    mockOrder.push('load')
    return Promise.resolve('the tile')
  })
  beforeEach(() => load.mockClear())

  it('loads the tile only after both checks have passed', async () => {
    await expect(playTile(qc, client, TILE, load)).resolves.toEqual({
      played: true,
      loaded: 'the tile',
    })
    expect(mockOrder).toEqual(['paused?', 'trusted?', 'load'])
  })

  it('loads nothing while tiles are paused', async () => {
    mockPaused.mockResolvedValue({enabled: false})
    await expect(playTile(qc, client, TILE, load)).resolves.toEqual({
      played: false,
      refused: 'paused',
    })
    expect(load).not.toHaveBeenCalled()
  })

  it('loads nothing of a tile whose author is not verified', async () => {
    mockTrusted.mockResolvedValue(false)
    await expect(playTile(qc, client, TILE, load)).resolves.toEqual({
      played: false,
      refused: 'untrusted',
    })
    expect(load).not.toHaveBeenCalled()
  })

  it('leaves a failure to load to the caller', async () => {
    load.mockRejectedValueOnce(new Error('no loader'))
    await expect(playTile(qc, client, TILE, load)).rejects.toThrow('no loader')
  })

  it('gives up, and loads nothing, when the checks never answer', async () => {
    jest.useFakeTimers()
    try {
      mockTrusted.mockReturnValue(new Promise(() => {}))
      const played = playTile(qc, client, TILE, load)
      const outcome = expect(played).rejects.toBeInstanceOf(
        TileChecksTimeoutError,
      )
      await jest.advanceTimersByTimeAsync(TILE_CHECKS_TIMEOUT_MS + 1)
      await outcome
      expect(load).not.toHaveBeenCalled()
    } finally {
      jest.useRealTimers()
    }
  })
})
