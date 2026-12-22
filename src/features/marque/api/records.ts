/**
 * Marque's records on the user's PDS (docs.marque.at/records).
 *
 * An account keeps each kind of record in one of two places: in its public
 * repository, or - when it has chosen private records and its PDS supports
 * atproto Spaces - in its personal Marque space. Marque only applies a record
 * written where that kind already lives, and ignores (and may remove) one
 * written to the other place. So every read here looks in the space first, and
 * every write goes back to wherever the read found that kind.
 *
 * New records start out public: that is where Marque reads the records of an
 * account that registered through a partner app, and Marque moves them itself
 * if the account has since chosen private records. We never create the space.
 */
import {type Client, type DidString, XrpcResponseError} from '@atproto/lex'

import {atprotoTxtName, findDomainForHandle} from '../handle'
import {type OrderItem} from './partner'
import {spaceListRecords, spacePutRecord} from './schemas'

const DOMAIN_COLLECTION = 'at.marque.domain'
const DNS_COLLECTION = 'at.marque.dns'
const PORTFOLIO_SPACE_TYPE = 'at.marque.portfolio'

type Collection = typeof DOMAIN_COLLECTION | typeof DNS_COLLECTION

/** Where an account keeps one kind of record. */
export type RecordHome = 'repo' | 'space'

/**
 * How the account's Marque space answered:
 * - `records`: it holds records of the kind asked for.
 * - `empty`: there is no space, or it has none of that kind.
 * - `unsupported`: the PDS has no Spaces support.
 * - `denied`: the PDS has Spaces, but this session may not read the space. The
 *   account's records may be private and out of our reach.
 */
export type SpaceAccess = 'records' | 'empty' | 'unsupported' | 'denied'

type StoredRecord = {
  uri: string
  cid: string
  rkey: string
  value: Record<string, unknown>
}

type CollectionSnapshot = {
  home: RecordHome
  spaceAccess: SpaceAccess
  records: StoredRecord[]
}

export type MarqueDomain = {
  uri: string
  cid: string
  domain: string
  status: string
  nameServers: string[]
}

export type AtprotoTxtResult = {
  status: 'created' | 'exists' | 'conflict' | 'not-owned'
  /** Where the zone lives. A space is applied more slowly than the repo. */
  home: RecordHome
  /** Set when the account's private records could not be checked. */
  spaceAccess: SpaceAccess
}

/** TTL for the handle's TXT entry. Short, so a handle change settles fast. */
const ATPROTO_TXT_TTL = 300

/*
 * A PDS does not grow Spaces support mid-session, so remember the accounts
 * whose PDS lacks it and skip the request that is known to fail.
 */
const accountsWithoutSpaces = new Set<string>()

function portfolioSpace(did: DidString) {
  return `at:space/${did}/${PORTFOLIO_SPACE_TYPE}/self`
}

/**
 * Sort a failed space read into "nothing there", "cannot do Spaces" or "not
 * allowed". Anything else - an outage, a rate limit - is rethrown, because
 * guessing "public" for an account with private records would send its next
 * write to the wrong place.
 */
function classifySpaceError(error: unknown): Exclude<SpaceAccess, 'records'> {
  if (!(error instanceof XrpcResponseError)) throw error
  const {error: code, status, message} = error
  if (code === 'SpaceNotFound' || code === 'RepoNotFound') return 'empty'
  if (status === 401 || status === 403 || /scope/i.test(`${code} ${message}`)) {
    return 'denied'
  }
  if (
    code === 'MethodNotImplemented' ||
    message.includes('No service configured') ||
    // How a PDS that has never heard of the method answers.
    status === 400 ||
    status === 404 ||
    status === 501
  ) {
    return 'unsupported'
  }
  throw error
}

async function listSpaceRecords(
  client: Client,
  did: DidString,
  collection: Collection,
): Promise<{access: SpaceAccess; records: StoredRecord[]}> {
  if (accountsWithoutSpaces.has(did)) {
    return {access: 'unsupported', records: []}
  }
  const space = portfolioSpace(did)
  const records: StoredRecord[] = []
  let cursor: string | undefined
  try {
    do {
      const page = await client.call(spaceListRecords, {
        space,
        repo: did,
        collection,
        cursor,
      })
      for (const {rkey, cid, value} of page.records) {
        // Space listings carry no URI, so build the record's address.
        records.push({
          uri: `${space}/${did}/${collection}/${rkey}`,
          cid,
          rkey,
          value,
        })
      }
      cursor = page.cursor
    } while (cursor)
  } catch (error) {
    const access = classifySpaceError(error)
    if (access === 'unsupported') accountsWithoutSpaces.add(did)
    return {access, records: []}
  }
  return {access: records.length > 0 ? 'records' : 'empty', records}
}

async function listRepoRecords(
  client: Client,
  did: DidString,
  collection: Collection,
): Promise<StoredRecord[]> {
  const records: StoredRecord[] = []
  let cursor: string | undefined
  do {
    const {body} = await client.listRecords(collection, {
      repo: did,
      limit: 100,
      cursor,
    })
    for (const {uri, cid, value} of body.records) {
      const rkey = uri.split('/').pop()
      if (rkey) records.push({uri, cid, rkey, value})
    }
    cursor = body.cursor
  } while (cursor)
  return records
}

/**
 * Read every record of one kind from wherever the account keeps that kind.
 * Records in the space mean the kind is private; a record can briefly sit in
 * both places while Marque moves it, and the space copy is then the live one.
 */
async function readCollection(
  client: Client,
  did: DidString,
  collection: Collection,
): Promise<CollectionSnapshot> {
  const {access, records} = await listSpaceRecords(client, did, collection)
  if (access === 'records') {
    return {home: 'space', spaceAccess: access, records}
  }
  return {
    home: 'repo',
    spaceAccess: access,
    records: await listRepoRecords(client, did, collection),
  }
}

async function writeRecord(
  client: Client,
  did: DidString,
  home: RecordHome,
  collection: Collection,
  rkey: string,
  value: Record<string, unknown>,
): Promise<{uri: string; cid: string}> {
  const record = {...value, $type: collection}
  if (home === 'space') {
    return client.call(spacePutRecord, {
      space: portfolioSpace(did),
      repo: did,
      collection,
      rkey,
      record,
    })
  }
  const {body} = await client.putRecord(record, rkey, {
    repo: did,
    // The PDS has no lexicon for Marque's collections to validate against.
    validate: false,
  })
  return {uri: body.uri, cid: body.cid}
}

function parseDomain(record: StoredRecord): MarqueDomain | null {
  const {domain, status, nameServers} = record.value
  if (typeof domain !== 'string' || typeof status !== 'string') return null
  return {
    uri: record.uri,
    cid: record.cid,
    domain,
    status,
    nameServers: Array.isArray(nameServers)
      ? nameServers.filter((ns): ns is string => typeof ns === 'string')
      : [],
  }
}

function isAtprotoTxt(entry: unknown, name: string) {
  return (
    !!entry &&
    typeof entry === 'object' &&
    'name' in entry &&
    'recordType' in entry &&
    entry.name === name &&
    typeof entry.recordType === 'string' &&
    entry.recordType.toUpperCase() === 'TXT'
  )
}

/**
 * The account's Marque domains, active or not, with how its space answered so
 * callers can tell "no domains" from "private domains we may not read".
 */
export async function listMarqueDomains(
  client: Client,
  did: DidString,
): Promise<{domains: MarqueDomain[]; spaceAccess: SpaceAccess}> {
  const {records, spaceAccess} = await readCollection(
    client,
    did,
    DOMAIN_COLLECTION,
  )
  return {
    domains: records.flatMap(record => parseDomain(record) ?? []),
    spaceAccess,
  }
}

/**
 * Record a newly registered domain on the user's PDS so Marque starts serving
 * it: the `at.marque.domain` record first, then the `at.marque.dns` zone that
 * references it. Both are keyed by the domain name.
 *
 * Safe to repeat. A record that already exists is left alone, so resuming an
 * interrupted purchase never resets a zone or a setting changed since.
 */
export async function publishRegisteredDomain(
  client: Client,
  did: DidString,
  item: OrderItem,
) {
  const {domain} = item
  const nameServers = item.nameServers ?? []
  const createdAt = new Date().toISOString()

  const domains = await readCollection(client, did, DOMAIN_COLLECTION)
  const subject =
    domains.records.find(record => record.rkey === domain) ??
    (await writeRecord(client, did, domains.home, DOMAIN_COLLECTION, domain, {
      domain,
      status: 'active',
      registeredAt: item.registeredAt,
      expiresAt: item.expiresAt,
      nameServers,
      autoRenew: false,
      createdAt,
    }))

  // Without nameservers there is no zone for Marque to serve.
  if (nameServers.length === 0) return

  const zones = await readCollection(client, did, DNS_COLLECTION)
  if (zones.records.some(record => record.rkey === domain)) return
  await writeRecord(client, did, zones.home, DNS_COLLECTION, domain, {
    domain,
    subject: {uri: subject.uri, cid: subject.cid},
    records: [],
    createdAt,
  })
}

/**
 * Make sure the Marque zone that covers `handle` has the `_atproto` TXT entry
 * pointing it at this account, adding it when missing.
 *
 * The zone record replaces the whole zone on every write, so everything read
 * is written back untouched - including fields and entry properties this app
 * knows nothing about. An entry that points the name at another account is
 * left alone: that is the user's to resolve, never ours to overwrite.
 */
export async function ensureAtprotoTxtRecord(
  client: Client,
  did: DidString,
  handle: string,
): Promise<AtprotoTxtResult> {
  const {domains, spaceAccess: domainAccess} = await listMarqueDomains(
    client,
    did,
  )
  const domain = findDomainForHandle(
    domains.filter(d => d.status === 'active'),
    handle,
  )
  if (!domain) {
    return {status: 'not-owned', home: 'repo', spaceAccess: domainAccess}
  }

  const zones = await readCollection(client, did, DNS_COLLECTION)
  const {home, spaceAccess} = zones
  const zone = zones.records.find(record => record.rkey === domain.domain)
  const entries: unknown[] = Array.isArray(zone?.value.records)
    ? zone.value.records
    : []

  const name = atprotoTxtName(handle, domain.domain)
  const value = `did=${did}`
  const existing = entries.find(entry => isAtprotoTxt(entry, name))
  if (existing) {
    const matches = (existing as {value?: unknown}).value === value
    return {status: matches ? 'exists' : 'conflict', home, spaceAccess}
  }

  await writeRecord(client, did, home, DNS_COLLECTION, domain.domain, {
    domain: domain.domain,
    subject: {uri: domain.uri, cid: domain.cid},
    createdAt: new Date().toISOString(),
    ...zone?.value,
    records: [
      ...entries,
      {name, recordType: 'TXT', value, ttl: ATPROTO_TXT_TTL},
    ],
  })
  return {status: 'created', home, spaceAccess}
}
