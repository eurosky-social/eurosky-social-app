import {describe, expect, it, jest} from '@jest/globals'

import {type SyncedPodcasts} from '../types'

jest.mock('../library', () => ({
  applySynced: jest.fn(),
  getLibraryScope: jest.fn(),
  getSettings: jest.fn(),
  getSubscriptions: jest.fn(),
  getSynced: jest.fn(),
}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))
jest.mock('@bsky/sdk', () => ({updatePreferences: jest.fn()}))

const {
  MAX_SYNCED_SHOWS,
  mergePodcasts,
  podcastPrefsSchema,
  sameSynced,
  // Required after the mocks above, which an import would run ahead of.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
} = require('../sync') as typeof import('../sync')

function show(name: string, day = 1, title = name) {
  return {
    feedUrl: `https://${name}.example.eu/feed`,
    title,
    addedAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00.000Z`,
  }
}

const settings = {
  playbackRate: 1,
  skipBackSeconds: 15,
  skipForwardSeconds: 30,
  continuous: true,
}

function urls(value: SyncedPodcasts) {
  return value.shows.map(s => s.feedUrl.split('.')[0].slice(8))
}

describe('mergePodcasts', () => {
  it('puts this device on an account that has nothing yet', () => {
    const local = {shows: [show('a')], settings}
    expect(mergePodcasts({local, base: undefined, remote: undefined})).toEqual(
      local,
    )
  })

  it('joins both lists on a first sync, and takes the account settings', () => {
    const merged = mergePodcasts({
      local: {shows: [show('a', 3), show('b', 1)], settings},
      base: undefined,
      remote: {
        shows: [show('c', 2), show('b', 1, 'B on the account')],
        settings: {playbackRate: 1.5},
      },
    })
    expect(urls(merged)).toEqual(['a', 'c', 'b'])
    expect(merged.shows[2].title).toBe('B on the account')
    expect(merged.settings).toEqual({...settings, playbackRate: 1.5})
  })

  it('carries a follow made here onto the account', () => {
    const base = {shows: [show('a')], settings}
    const merged = mergePodcasts({
      local: {shows: [show('b', 2), show('a')], settings},
      base,
      remote: {shows: [show('c', 2), show('a')], settings},
    })
    expect(urls(merged)).toEqual(['b', 'c', 'a'])
  })

  it('carries an unfollow made here onto the account', () => {
    const base = {shows: [show('a'), show('b')], settings}
    const merged = mergePodcasts({
      local: {shows: [show('b')], settings},
      base,
      remote: base,
    })
    expect(urls(merged)).toEqual(['b'])
  })

  it('keeps a show unfollowed on another device unfollowed', () => {
    const base = {shows: [show('a'), show('b')], settings}
    const merged = mergePodcasts({
      local: base,
      base,
      remote: {shows: [show('b')], settings},
    })
    expect(urls(merged)).toEqual(['b'])
  })

  it('does not bring back a show both devices unfollowed', () => {
    const base = {shows: [show('a'), show('b')], settings}
    const merged = mergePodcasts({
      local: {shows: [show('b')], settings},
      base,
      remote: {shows: [show('b')], settings},
    })
    expect(urls(merged)).toEqual(['b'])
  })

  it('keeps a card refreshed here, and takes one refreshed elsewhere', () => {
    const base = {shows: [show('a'), show('b')], settings}
    const merged = mergePodcasts({
      local: {shows: [show('a', 1, 'A renamed here'), show('b')], settings},
      base,
      remote: {shows: [show('a'), show('b', 1, 'B renamed there')], settings},
    })
    expect(merged.shows.map(s => s.title)).toEqual([
      'A renamed here',
      'B renamed there',
    ])
  })

  it('merges settings one by one', () => {
    const merged = mergePodcasts({
      local: {shows: [], settings: {...settings, playbackRate: 2}},
      base: {shows: [], settings},
      remote: {shows: [], settings: {...settings, skipForwardSeconds: 60}},
    })
    expect(merged.settings).toEqual({
      ...settings,
      playbackRate: 2,
      skipForwardSeconds: 60,
    })
  })

  it('is settled once merged: a second round changes nothing', () => {
    const base = {shows: [show('a')], settings}
    const remote = {shows: [show('c', 2), show('a')], settings}
    const once = mergePodcasts({
      local: {shows: [show('b', 3), show('a')], settings},
      base,
      remote,
    })
    const twice = mergePodcasts({local: once, base: once, remote: once})
    expect(sameSynced(once, twice)).toBe(true)
  })

  it('stops at the most shows an account keeps', () => {
    const shows = Array.from({length: MAX_SYNCED_SHOWS + 5}, (_, i) =>
      show(`s${i}`),
    )
    const merged = mergePodcasts({
      local: {shows, settings},
      base: undefined,
      remote: undefined,
    })
    expect(merged.shows).toHaveLength(MAX_SYNCED_SHOWS)
  })
})

describe('sameSynced', () => {
  it('ignores empty optional fields, but not order', () => {
    const a = show('a')
    const b = show('b')
    expect(
      sameSynced(
        {shows: [{...a, author: undefined}], settings},
        {shows: [a], settings},
      ),
    ).toBe(true)
    expect(
      sameSynced({shows: [a, b], settings}, {shows: [b, a], settings}),
    ).toBe(false)
    expect(sameSynced(undefined, {shows: [], settings})).toBe(false)
  })
})

describe('podcastPrefsSchema', () => {
  it('reads an entry with parts missing or added', () => {
    expect(
      podcastPrefsSchema.parse({$type: 'app.bsky.podcasts.prefs', later: 1}),
    ).toEqual({shows: [], settings: {}})
  })

  it('refuses a show without a feed address', () => {
    expect(
      podcastPrefsSchema.safeParse({shows: [{title: 'x', addedAt: 'y'}]})
        .success,
    ).toBe(false)
  })
})

describe('syncPodcasts', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const library = require('../library') as {
    [name: string]: jest.Mock<(...args: unknown[]) => unknown>
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const {syncPodcasts} = require('../sync') as typeof import('../sync')

  /** Stands in for the PDS client: runs the update against a stored list. */
  function fakeClient(stored: Record<string, unknown>[]) {
    const state = {stored, writes: 0}
    const client = {
      call: (
        _action: unknown,
        update: (current: unknown[]) => unknown[] | false,
      ) => {
        const result = update(state.stored)
        if (result !== false) {
          state.stored = result as Record<string, unknown>[]
          state.writes++
        }
        return Promise.resolve()
      },
    }
    return {state, client: client as never}
  }

  function device(shows: ReturnType<typeof show>[], scope = 'did:plc:me') {
    library.getLibraryScope.mockReturnValue(scope)
    library.getSubscriptions.mockReturnValue(shows)
    library.getSettings.mockReturnValue({...settings, consented: true})
    library.getSynced.mockReturnValue(undefined)
    library.applySynced.mockClear()
  }

  it('writes the entry beside the other preferences, without consent', async () => {
    device([show('a')])
    const other = {
      $type: 'app.bsky.actor.defs#adultContentPref',
      enabled: false,
    }
    const {state, client} = fakeClient([other])
    await syncPodcasts(client, 'did:plc:me')

    expect(state.stored).toHaveLength(2)
    expect(state.stored[0]).toBe(other)
    expect(state.stored[1]).toMatchObject({
      $type: 'app.bsky.podcasts.prefs',
      shows: [show('a')],
      settings,
    })
    expect(JSON.stringify(state.stored[1])).not.toContain('consented')
    expect(library.applySynced).toHaveBeenCalledTimes(1)
  })

  it('takes the account’s shows without writing when nothing is new', async () => {
    device([])
    const entry = {
      $type: 'app.bsky.podcasts.prefs',
      shows: [show('a')],
      settings,
    }
    const {state, client} = fakeClient([entry])
    await syncPodcasts(client, 'did:plc:me')

    expect(state.writes).toBe(0)
    expect(library.applySynced).toHaveBeenCalledWith({
      shows: [show('a')],
      settings,
    })
  })

  it('does nothing when the library has moved to another account', async () => {
    device([show('a')], 'did:plc:other')
    const {state, client} = fakeClient([])
    await syncPodcasts(client, 'did:plc:me')

    expect(state.writes).toBe(0)
    expect(library.applySynced).not.toHaveBeenCalled()
  })
})
