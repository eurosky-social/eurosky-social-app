import {getEventLinkCard} from '../linkCard'

// The app-wide mock of `multiformats/cid` can't tell a CID from anything else.
jest.unmock('multiformats/cid')

const mockGetEvent = jest.fn()
const mockResolveHostPds = jest.fn()
const mockGetRecord = jest.fn()
const mockAppviewCall = jest.fn()

jest.mock('../api', () => ({
  ...jest.requireActual<typeof import('../api')>('../api'),
  getEvent: (...args: unknown[]) => mockGetEvent(...args),
}))
jest.mock('../hostPds', () => ({
  HostPdsError: class HostPdsError extends Error {},
  resolveHostPds: (...args: unknown[]) => mockResolveHostPds(...args),
  getEventRecordFromPds: (...args: unknown[]) => mockGetRecord(...args),
}))

const HOST = 'did:plc:host'
const CID = 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7ru'
const client = {call: mockAppviewCall} as never
const ref = {actor: 'alice.test', rkey: '3kxyz', isBrandLink: true}

const record = {
  name: 'Meetup',
  description: 'Come along',
  media: [
    {role: 'banner', content: {ref: {$link: CID}, mimeType: 'image/png'}},
  ],
}

beforeEach(() => {
  jest.clearAllMocks()
  mockAppviewCall.mockResolvedValue({did: HOST, handle: 'alice.test'})
  mockGetEvent.mockRejectedValue(new Error('index down'))
  mockResolveHostPds.mockResolvedValue('https://pds.example')
  mockGetRecord.mockResolvedValue({cid: 'cid', value: record})
})

test('describes the event, with its image', async () => {
  const card = await getEventLinkCard(client, ref)
  expect(mockGetRecord).toHaveBeenCalledWith(
    'https://pds.example',
    HOST,
    '3kxyz',
  )
  expect(card).toMatchObject({title: 'Meetup', description: 'Come along'})
  expect(card?.image).toMatch(`/${HOST}/${CID}@jpeg`)
})

test('leaves the image off when the host has labels', async () => {
  mockAppviewCall.mockResolvedValue({
    did: HOST,
    handle: 'alice.test',
    labels: [{src: 'did:plc:mod', uri: HOST, val: 'porn', cts: ''}],
  })
  const card = await getEventLinkCard(client, ref)
  expect(card?.title).toBe('Meetup')
  expect(card?.image).toBeUndefined()
})

test('is undefined when the event is gone', async () => {
  mockGetRecord.mockRejectedValue(new Error('Could not locate record: x'))
  await expect(getEventLinkCard(client, ref)).resolves.toBeUndefined()
})
