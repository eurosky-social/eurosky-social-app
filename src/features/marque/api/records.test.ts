import {type Client, type DidString, XrpcResponseError} from '@atproto/lex'
import {beforeEach, describe, expect, it, jest} from '@jest/globals'

import {
  ensureAtprotoTxtRecord,
  listMarqueDomains,
  publishRegisteredDomain,
} from './records'
import {spaceListRecords, spacePutRecord} from './schemas'

const SPACE_LIST = 'com.atproto.space.listRecords'
const SPACE_PUT = 'com.atproto.space.putRecord'

type Stored = Record<string, Record<string, unknown>>

function xrpcError(status: number, error: string, message = error) {
  const body = {error, message}
  return new XrpcResponseError(
    spaceListRecords,
    new Response(JSON.stringify(body), {status}),
    {encoding: 'application/json', body},
  )
}

let accountCounter = 0

/**
 * A PDS holding Marque records in its public repo and, when `space` is given
 * as records rather than an error, in the account's Marque space.
 */
function mockPds({
  repo = {},
  space = xrpcError(501, 'MethodNotImplemented'),
}: {
  repo?: {domain?: Stored; dns?: Stored}
  space?: {domain?: Stored; dns?: Stored} | Error
}) {
  // Spaces support is remembered per account, so every PDS gets its own.
  const did = `did:plc:account${accountCounter++}` as DidString
  const spaceUri = `at:space/${did}/at.marque.portfolio/self`
  const kind = (collection: string) =>
    collection === 'at.marque.domain' ? 'domain' : 'dns'

  const call = jest.fn(
    (method: unknown, input: Record<string, unknown>): Promise<unknown> => {
      if (space instanceof Error) return Promise.reject(space)
      const stored = (space[kind(input.collection as string)] ??= {})
      if (method === spaceListRecords) {
        return Promise.resolve({
          records: Object.entries(stored).map(([rkey, value]) => ({
            rkey,
            cid: `cid-space-${rkey}`,
            value,
          })),
        })
      }
      if (method === spacePutRecord) {
        const rkey = input.rkey as string
        stored[rkey] = input.record as Record<string, unknown>
        return Promise.resolve({
          uri: `${spaceUri}/${did}/${input.collection as string}/${rkey}`,
          cid: `cid-space-${rkey}`,
        })
      }
      return Promise.reject(new Error('unexpected call'))
    },
  )
  const listRecords = jest.fn((collection: string) =>
    Promise.resolve({
      body: {
        records: Object.entries(repo[kind(collection)] ?? {}).map(
          ([rkey, value]) => ({
            uri: `at://${did}/${collection}/${rkey}`,
            cid: `cid-repo-${rkey}`,
            value,
          }),
        ),
      },
    }),
  )
  const putRecord = jest.fn((record: Record<string, unknown>, rkey: string) => {
    const collection = record.$type as string
    ;(repo[kind(collection)] ??= {})[rkey] = record
    return Promise.resolve({
      body: {
        uri: `at://${did}/${collection}/${rkey}`,
        cid: `cid-repo-${rkey}`,
      },
    })
  })
  const client = {call, listRecords, putRecord} as unknown as Client
  const spaceCalls = (nsid: string) =>
    call.mock.calls.filter(
      ([method]) => (method as {nsid?: string}).nsid === nsid,
    )
  return {client, did, spaceUri, repo, space, putRecord, spaceCalls}
}

const activeDomain = (domain: string) => ({
  $type: 'at.marque.domain',
  domain,
  status: 'active',
  nameServers: ['stratus.mqdns.de'],
})

const item = {
  domain: 'alice.com',
  status: 'active',
  registeredAt: '2026-12-01T00:00:00Z',
  expiresAt: '2027-12-01T00:00:00Z',
  nameServers: ['stratus.mqdns.de'],
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('listMarqueDomains', () => {
  it('reads the public repo when the PDS has no Spaces support', async () => {
    const pds = mockPds({
      repo: {domain: {'alice.com': activeDomain('alice.com')}},
    })
    const result = await listMarqueDomains(pds.client, pds.did)
    expect(result.spaceAccess).toBe('unsupported')
    expect(result.domains).toMatchObject([
      {domain: 'alice.com', uri: `at://${pds.did}/at.marque.domain/alice.com`},
    ])
  })

  it('stops asking a PDS without Spaces support', async () => {
    const pds = mockPds({})
    await listMarqueDomains(pds.client, pds.did)
    await listMarqueDomains(pds.client, pds.did)
    expect(pds.spaceCalls(SPACE_LIST)).toHaveLength(1)
  })

  it('prefers the space when it holds the records', async () => {
    const pds = mockPds({
      repo: {domain: {'stale.com': activeDomain('stale.com')}},
      space: {domain: {'alice.com': activeDomain('alice.com')}},
    })
    const result = await listMarqueDomains(pds.client, pds.did)
    expect(result.spaceAccess).toBe('records')
    expect(result.domains).toMatchObject([
      {
        domain: 'alice.com',
        uri: `${pds.spaceUri}/${pds.did}/at.marque.domain/alice.com`,
      },
    ])
  })

  it('falls back to the repo when the account has no space', async () => {
    const pds = mockPds({
      repo: {domain: {'alice.com': activeDomain('alice.com')}},
      space: xrpcError(400, 'SpaceNotFound'),
    })
    const result = await listMarqueDomains(pds.client, pds.did)
    expect(result.spaceAccess).toBe('empty')
    expect(result.domains).toHaveLength(1)
  })

  it('reports a space this session may not read', async () => {
    const pds = mockPds({space: xrpcError(403, 'InsufficientScope')})
    const result = await listMarqueDomains(pds.client, pds.did)
    expect(result).toEqual({domains: [], spaceAccess: 'denied'})
  })

  it('does not swallow unrelated failures', async () => {
    const pds = mockPds({space: xrpcError(500, 'InternalServerError')})
    await expect(listMarqueDomains(pds.client, pds.did)).rejects.toThrow()
  })
})

describe('publishRegisteredDomain', () => {
  it('writes the domain, then a zone that references it, publicly', async () => {
    const pds = mockPds({space: {}})
    await publishRegisteredDomain(pds.client, pds.did, item)

    expect(pds.spaceCalls(SPACE_PUT)).toHaveLength(0)
    expect(pds.putRecord.mock.calls.map(([record]) => record.$type)).toEqual([
      'at.marque.domain',
      'at.marque.dns',
    ])
    expect(pds.repo.domain?.['alice.com']).toMatchObject({
      domain: 'alice.com',
      status: 'active',
      expiresAt: item.expiresAt,
      nameServers: item.nameServers,
    })
    expect(pds.repo.dns?.['alice.com']).toMatchObject({
      domain: 'alice.com',
      records: [],
      subject: {
        uri: `at://${pds.did}/at.marque.domain/alice.com`,
        cid: 'cid-repo-alice.com',
      },
    })
  })

  it('writes to the space once the account keeps that kind there', async () => {
    const pds = mockPds({
      space: {
        domain: {'other.com': activeDomain('other.com')},
        dns: {'other.com': {domain: 'other.com', records: []}},
      },
    })
    await publishRegisteredDomain(pds.client, pds.did, item)

    expect(pds.putRecord).not.toHaveBeenCalled()
    expect(pds.spaceCalls(SPACE_PUT)).toHaveLength(2)
    expect((pds.space as {dns: Stored}).dns['alice.com']).toMatchObject({
      subject: {uri: `${pds.spaceUri}/${pds.did}/at.marque.domain/alice.com`},
    })
  })

  it('leaves existing records alone when run again', async () => {
    const zone = {domain: 'alice.com', records: [{name: '@', recordType: 'A'}]}
    const pds = mockPds({
      repo: {
        domain: {'alice.com': activeDomain('alice.com')},
        dns: {'alice.com': zone},
      },
    })
    await publishRegisteredDomain(pds.client, pds.did, item)
    expect(pds.putRecord).not.toHaveBeenCalled()
    expect(pds.repo.dns?.['alice.com']).toBe(zone)
  })

  it('skips the zone for a domain without nameservers', async () => {
    const pds = mockPds({})
    await publishRegisteredDomain(pds.client, pds.did, {
      ...item,
      nameServers: [],
    })
    expect(pds.putRecord).toHaveBeenCalledTimes(1)
  })
})

describe('ensureAtprotoTxtRecord', () => {
  const zone = (records: unknown[]) => ({
    $type: 'at.marque.dns',
    domain: 'alice.com',
    subject: {uri: 'at://subject', cid: 'cid-subject'},
    createdAt: '2026-01-01T00:00:00Z',
    records,
  })

  it('appends the entry and keeps everything else in the zone', async () => {
    const website = {
      name: '@',
      recordType: 'A',
      value: '192.0.2.10',
      ttl: 3600,
      proxied: true,
    }
    const pds = mockPds({
      repo: {
        domain: {'alice.com': activeDomain('alice.com')},
        dns: {'alice.com': zone([website])},
      },
    })
    const result = await ensureAtprotoTxtRecord(
      pds.client,
      pds.did,
      'me.alice.com',
    )

    expect(result).toMatchObject({status: 'created', home: 'repo'})
    expect(pds.repo.dns?.['alice.com']).toEqual({
      ...zone([
        website,
        {
          name: '_atproto.me',
          recordType: 'TXT',
          value: `did=${pds.did}`,
          ttl: 300,
        },
      ]),
    })
  })

  it('creates the zone when the domain has none yet', async () => {
    const pds = mockPds({
      repo: {domain: {'alice.com': activeDomain('alice.com')}},
    })
    await ensureAtprotoTxtRecord(pds.client, pds.did, 'alice.com')
    expect(pds.repo.dns?.['alice.com']).toMatchObject({
      domain: 'alice.com',
      subject: {uri: `at://${pds.did}/at.marque.domain/alice.com`},
      records: [{name: '_atproto', recordType: 'TXT'}],
    })
  })

  it('writes a private zone back to the space', async () => {
    const pds = mockPds({
      repo: {domain: {'alice.com': activeDomain('alice.com')}},
      space: {dns: {'alice.com': zone([])}},
    })
    const result = await ensureAtprotoTxtRecord(
      pds.client,
      pds.did,
      'alice.com',
    )
    expect(result).toMatchObject({status: 'created', home: 'space'})
    expect(pds.putRecord).not.toHaveBeenCalled()
    expect(pds.spaceCalls(SPACE_PUT)).toHaveLength(1)
  })

  it('does nothing when the entry is already there', async () => {
    const pds = mockPds({
      repo: {domain: {'alice.com': activeDomain('alice.com')}},
    })
    pds.repo.dns = {
      'alice.com': zone([
        {name: '_atproto', recordType: 'txt', value: `did=${pds.did}`, ttl: 60},
      ]),
    }
    const result = await ensureAtprotoTxtRecord(
      pds.client,
      pds.did,
      'alice.com',
    )
    expect(result.status).toBe('exists')
    expect(pds.putRecord).not.toHaveBeenCalled()
  })

  it('never overwrites an entry that points at another account', async () => {
    const pds = mockPds({
      repo: {
        domain: {'alice.com': activeDomain('alice.com')},
        dns: {
          'alice.com': zone([
            {
              name: '_atproto',
              recordType: 'TXT',
              value: 'did=did:plc:someoneelse',
              ttl: 300,
            },
          ]),
        },
      },
    })
    const result = await ensureAtprotoTxtRecord(
      pds.client,
      pds.did,
      'alice.com',
    )
    expect(result.status).toBe('conflict')
    expect(pds.putRecord).not.toHaveBeenCalled()
  })

  it('refuses a handle outside the active Marque domains', async () => {
    const pds = mockPds({
      repo: {
        domain: {
          'alice.com': {...activeDomain('alice.com'), status: 'pending'},
        },
      },
    })
    const result = await ensureAtprotoTxtRecord(
      pds.client,
      pds.did,
      'alice.com',
    )
    expect(result.status).toBe('not-owned')
    expect(pds.putRecord).not.toHaveBeenCalled()
  })
})
