import {afterEach, describe, expect, it, jest} from '@jest/globals'

import {
  ATMOCHI_PET_COLLECTION,
  atmochiRecordUrl,
  readAtmochiSheet,
} from '../atmochi/sheet'
import {atmochiSpecies} from '../atmochi/species'
import {fetchAtmochiPet} from '../atmochi/useAtmochiPet'

jest.mock('#/state/session', () => ({useSession: jest.fn()}))
const mockResolvePds = jest.fn<(args: {did: string}) => Promise<unknown>>()
jest.mock('#/state/session/identity-resolver', () => ({
  resolveDidServiceEndpoint: (args: {did: string}) => mockResolvePds(args),
}))

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
const PDS = 'https://pds.example.com'
const CID = 'bafkreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm'
const blob = {
  $type: 'blob',
  ref: {$link: CID},
  mimeType: 'image/png',
  size: 900,
}
const SHEET = {
  spriteSheet: blob,
  width: 72,
  height: 96,
  rows: 4,
  columns: 3,
  frames: 12,
  frameWidth: 24,
  frameHeight: 24,
  animationSpeed: 200,
  look: 'inkling|rose',
}
/** A pet record with private parts the companion must never carry. */
const RECORD = {
  $type: ATMOCHI_PET_COLLECTION,
  name: 'Pebble',
  form: 'inkling',
  happiness: 4200,
  inventory: [{id: 'i1', item: 'secretCouch'}],
  bank: {code: 77},
  spriteSheet: SHEET,
}
const BLOB_URL = `${PDS}/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aaaaaaaaaaaaaaaaaaaaaaaaa&cid=${CID}`
const READ = {
  url: BLOB_URL,
  width: 72,
  height: 96,
  rows: 4,
  columns: 3,
  frame: 24,
  speed: 200,
}

describe('reading the shared sheet', () => {
  it('keeps the sheet and nothing else', () => {
    const sheet = readAtmochiSheet(RECORD, DID, `${PDS}/`)
    expect(sheet).toEqual(READ)
    expect(JSON.stringify(sheet)).not.toMatch(/Pebble|secretCouch|bank|look/)
  })

  it('has none for a pet that shares no sheet, or a record that is no pet', () => {
    expect(
      readAtmochiSheet({...RECORD, spriteSheet: undefined}, DID, PDS),
    ).toBeUndefined()
    expect(readAtmochiSheet({...RECORD, $type: 'x.y.z'}, DID, PDS)).toBe(
      undefined,
    )
    expect(readAtmochiSheet(null, DID, PDS)).toBeUndefined()
  })

  it.each([
    [
      'a blob that is not a PNG',
      {spriteSheet: {...blob, mimeType: 'image/svg+xml'}},
    ],
    ['a blob without a CID', {spriteSheet: {...blob, ref: {$link: '../x?y='}}}],
    [
      'a plain URL in place of the blob',
      {spriteSheet: 'https://evil.example/x.png'},
    ],
    ['a blob over the size limit', {spriteSheet: {...blob, size: 5_000_000}}],
    ['frames wider than the sheet', {frameWidth: 48, frameHeight: 48}],
    ['frames that do not fill the sheet', {width: 80}],
    ['frames that are not square', {frameHeight: 32}],
    ['more frames than cells', {frames: 13}],
    ['a size that is not a whole number', {width: 72.5}],
    ['no rows', {rows: 0}],
    ['a missing size', {height: undefined}],
  ])('refuses %s', (_name, change) => {
    const record = {...RECORD, spriteSheet: {...SHEET, ...change}}
    expect(readAtmochiSheet(record, DID, PDS)).toBeUndefined()
  })

  it('refuses a sheet without a usable PDS or owner', () => {
    expect(readAtmochiSheet(RECORD, DID, 'javascript:alert(1)')).toBeUndefined()
    expect(readAtmochiSheet(RECORD, DID, 'http://pds.example.com')).toBe(
      undefined,
    )
    expect(
      readAtmochiSheet(RECORD, DID, 'https://user:pw@pds.example.com'),
    ).toBeUndefined()
    expect(readAtmochiSheet(RECORD, DID, undefined)).toBeUndefined()
    expect(readAtmochiSheet(RECORD, 'did:plc:x&cid=other', PDS)).toBe(undefined)
    expect(atmochiRecordUrl('did:plc:x&repo=other', PDS)).toBeUndefined()
  })

  it('falls back to the default speed', () => {
    const record = {...RECORD, spriteSheet: {...SHEET, animationSpeed: 1}}
    expect(readAtmochiSheet(record, DID, PDS)?.speed).toBe(180)
  })
})

describe('the companion species', () => {
  it('walks 0, 1, 2, 1 in the row it faces, without mirroring', () => {
    const species = atmochiSpecies(READ)
    expect(species).toMatchObject({frame: 24, cols: 3, rows: 4, size: 72})
    for (const clip of Object.values(species.clips)) {
      expect(clip.pad).toBe(1)
    }
    expect(species.sheets.default).toEqual({uri: BLOB_URL})
    expect(species.clips.WalkLeft).toMatchObject({row: 1, order: [0, 1, 2, 1]})
    expect(species.clips.WalkRight).toMatchObject({row: 2, frames: 4, fps: 5})
    expect(species.clips.Idle).toMatchObject({row: 0, col: 1, frames: 1})
    expect(species.behavior.walkLeft).toBe('WalkLeft')
  })

  it('hops and lands without turning away when tapped', () => {
    const {clips, behavior} = atmochiSpecies(READ)
    expect(behavior.reactions).toEqual(['Hop'])
    const hop = clips.Hop
    expect(hop).toMatchObject({row: 0, col: 1})
    expect(hop.order).toEqual(Array(hop.frames).fill(0))
    expect(hop.lift).toEqual([0, 2, 4, 5, 5, 4, 2, 0])
  })

  it('only uses states it defines', () => {
    const {clips, behavior, loopStates} = atmochiSpecies(READ)
    const used = [
      behavior.idle,
      behavior.walk,
      behavior.walkLeft!,
      ...behavior.reactions,
      ...behavior.ambient.map(a => a.state),
      ...loopStates,
    ]
    for (const state of used) expect(clips[state]).toBeDefined()
    // A reaction has to end for the pet to walk on.
    for (const state of behavior.reactions) {
      expect(loopStates).not.toContain(state)
    }
  })

  it('stays inside a sheet with fewer rows or columns', () => {
    const small = {...READ, rows: 1, columns: 2, width: 48, height: 24}
    const species = atmochiSpecies(small)
    expect(species.behavior.walkLeft).toBeUndefined()
    for (const clip of Object.values(species.clips)) {
      for (let i = 0; i < clip.frames; i++) {
        const cell = clip.row * 2 + (clip.col ?? 0) + (clip.order?.[i] ?? i)
        expect(cell).toBeLessThan(2)
      }
    }
    // Large frames are shown at the cap rather than scaled up.
    expect(atmochiSpecies({...READ, frame: 200}).size).toBe(72)
  })
})

describe('fetching the pet', () => {
  const fetchMock = jest.fn<typeof fetch>()
  const realFetch = global.fetch
  const measure = () => Promise.resolve({width: 72, height: 96})
  const respond = (body: unknown, status = 200) =>
    fetchMock.mockImplementation(() =>
      Promise.resolve(new Response(JSON.stringify(body), {status})),
    )
  global.fetch = fetchMock

  afterEach(() => {
    fetchMock.mockReset()
    mockResolvePds.mockReset()
  })
  afterAll(() => {
    global.fetch = realFetch
  })

  it('reads the record from the account’s PDS, with a GET only', async () => {
    respond({value: RECORD})
    const pet = await fetchAtmochiPet({did: DID, pds: `${PDS}/`, measure})
    expect(pet).toEqual({status: 'ready', sheet: READ})
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(
      `${PDS}/xrpc/com.atproto.repo.getRecord?repo=did%3Aplc%3Aaaaaaaaaaaaaaaaaaaaaaaaa&collection=dev.arigonzalez.atmochi.pet&rkey=self`,
    )
    expect(init?.method).toBeUndefined()
    expect(init?.body).toBeUndefined()
    expect(mockResolvePds).not.toHaveBeenCalled()
  })

  it('resolves the PDS when the account does not carry one', async () => {
    mockResolvePds.mockResolvedValue(PDS)
    respond({value: RECORD})
    const pet = await fetchAtmochiPet({did: DID, measure})
    expect(pet.status).toBe('ready')
    expect(mockResolvePds).toHaveBeenCalledWith(
      expect.objectContaining({did: DID, id: '#atproto_pds'}),
    )
  })

  it('has no pet without a record', async () => {
    respond({error: 'RecordNotFound'}, 400)
    expect(await fetchAtmochiPet({did: DID, pds: PDS, measure})).toEqual({
      status: 'none',
    })
  })

  it('is unshared without a sheet, or with one that is not as described', async () => {
    respond({value: {...RECORD, spriteSheet: undefined}})
    expect(await fetchAtmochiPet({did: DID, pds: PDS, measure})).toEqual({
      status: 'unshared',
    })
    respond({value: RECORD})
    const wrong = () => Promise.resolve({width: 4096, height: 4096})
    expect(
      (await fetchAtmochiPet({did: DID, pds: PDS, measure: wrong})).status,
    ).toBe('unshared')
  })

  it('allows retries when a shared image fails to load', async () => {
    respond({value: RECORD})
    const broken = () => Promise.reject(new Error('no image'))
    await expect(
      fetchAtmochiPet({did: DID, pds: PDS, measure: broken}),
    ).rejects.toThrow('no image')
  })

  it('throws on a failing PDS so the query can retry', async () => {
    respond({}, 502)
    await expect(
      fetchAtmochiPet({did: DID, pds: PDS, measure}),
    ).rejects.toThrow()
  })
})
