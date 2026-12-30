import { type DecoConfig, type HttpOptions, timedFetch } from './config.ts'
import { type GrantClient, type ListItem } from './types.ts'

const SUBSCRIBER_LIST_ITEM_COLLECTION = 'app.bsky.graph.listitem'
/** 100 records each; enough for the sweep to see the whole repo. */
const MAX_LIST_PAGES = 100

type Session = { did: string; accessJwt: string; refreshJwt: string }

class PdsError extends Error {
  constructor(
    message: string,
    public status: number,
    public error?: string,
  ) {
    super(message)
  }
}

async function sha256(value: string): Promise<Uint8Array> {
  return new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)),
  )
}

/**
 * `sub-` plus the SHA-256 of a value, used for Mollie idempotency keys.
 */
export async function stableRkey(value: string): Promise<string> {
  const hex = [...await sha256(value)]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
  return `sub-${hex}`
}

const TID_ALPHABET = '234567abcdefghijklmnopqrstuvwxyz'
/** 2023-01-01T00:00:00Z in microseconds. */
const TID_BASE_US = 1_672_531_200_000_000n
/** About 407 days of microseconds, so every derived TID lies in the past. */
const TID_SPAN_US = 1n << 45n

/**
 * The rkey of the service's list item for a subject in a list: a valid TID
 * (the listitem lexicon requires `key: tid`), derived from a hash of the list
 * URI and subject DID instead of the clock. Writes are idempotent, and the
 * same account can own separate test and production lists. Its timestamp
 * lies in 2023-2024, before the subscriber list existed, so it never
 * collides with an item added by hand.
 */
export async function grantRkey(
  subscriberListUri: string,
  subjectDid: string,
): Promise<string> {
  const hash = await sha256(`${subscriberListUri}\n${subjectDid}`)
  let bits = 0n
  for (const byte of hash.slice(0, 8)) bits = (bits << 8n) | BigInt(byte)
  const timestamp = TID_BASE_US + (bits >> 10n) % TID_SPAN_US
  let value = (timestamp << 10n) | (bits & 1023n)
  let tid = ''
  for (let index = 0; index < 13; index++) {
    tid = TID_ALPHABET[Number(value & 31n)] + tid
    value >>= 5n
  }
  return tid
}

export function createGrantClient(
  config: DecoConfig,
  http: HttpOptions = {},
): GrantClient {
  const fetch = timedFetch(http)
  let session: Session | undefined
  let sessionPromise: Promise<Session> | undefined

  async function request<T>(
    method: string,
    body: unknown,
    token?: string,
  ): Promise<T> {
    const response = await fetch(
      `${config.issuerPdsUrl}/xrpc/${method}`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
      },
    )
    const json = await response.json().catch(() => ({})) as Record<
      string,
      unknown
    >
    if (!response.ok) {
      throw new PdsError(
        `${method} failed (${response.status}): ${
          String(json.message || json.error || '')
        }`,
        response.status,
        typeof json.error === 'string' ? json.error : undefined,
      )
    }
    return json as T
  }

  async function query<T>(
    method: string,
    params: Record<string, string>,
  ): Promise<T> {
    const url = new URL(`${config.issuerPdsUrl}/xrpc/${method}`)
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value)
    }
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
    })
    if (!response.ok) {
      throw new PdsError(
        `${method} failed (${response.status})`,
        response.status,
      )
    }
    return (await response.json()) as T
  }

  async function login(): Promise<Session> {
    const next = await request<Session>('com.atproto.server.createSession', {
      identifier: config.issuerIdentifier,
      password: config.issuerAppPassword,
    })
    if (next.did !== config.issuerDid) {
      throw new Error(
        `Supporter list issuer login returned ${next.did}, expected ${config.issuerDid}`,
      )
    }
    session = next
    return next
  }

  function getSession(): Promise<Session> {
    if (session) return Promise.resolve(session)
    return (sessionPromise ??= login().finally(() => {
      sessionPromise = undefined
    }))
  }

  /**
   * An expired or rejected access token. The reference PDS answers an expired
   * access token with HTTP 400 `ExpiredToken`, not 401.
   */
  function isAuthFailure(error: unknown): boolean {
    if (!(error instanceof PdsError)) return false
    if (error.status === 401) return true
    return error.status === 400 &&
      (error.error === 'ExpiredToken' || error.error === 'InvalidToken')
  }

  async function renew(current: Session): Promise<Session> {
    try {
      const next = await request<Session>(
        'com.atproto.server.refreshSession',
        {},
        current.refreshJwt,
      )
      if (next.did !== config.issuerDid) throw new Error('Issuer DID changed')
      session = next
      return next
    } catch {
      session = undefined
      return login()
    }
  }

  let refreshing: { from: Session; promise: Promise<Session> } | undefined

  /**
   * One refresh for all requests that failed with the same session: a refresh
   * token is single-use, so parallel refreshes would log each other out.
   */
  function refresh(current: Session): Promise<Session> {
    // Another request already replaced this session.
    if (session && session !== current) return Promise.resolve(session)
    if (refreshing?.from !== current) {
      const promise = renew(current).finally(() => {
        if (refreshing?.promise === promise) refreshing = undefined
      })
      refreshing = { from: current, promise }
    }
    return refreshing.promise
  }

  async function authed<T>(method: string, body: unknown): Promise<T> {
    let current = await getSession()
    try {
      return await request<T>(method, body, current.accessJwt)
    } catch (error) {
      if (!isAuthFailure(error)) throw error
      try {
        current = await refresh(current)
      } catch (refreshError) {
        session = undefined
        throw refreshError
      }
      try {
        return await request<T>(method, body, current.accessJwt)
      } catch (retryError) {
        // Start from a fresh login next time rather than reuse a dead session.
        if (isAuthFailure(retryError) && session === current) {
          session = undefined
        }
        throw retryError
      }
    }
  }

  return {
    async put(subjectDid) {
      const rkey = await grantRkey(config.subscriberListUri, subjectDid)
      const result = await authed<{ uri: string }>(
        'com.atproto.repo.putRecord',
        {
          repo: config.issuerDid,
          collection: SUBSCRIBER_LIST_ITEM_COLLECTION,
          rkey,
          record: {
            $type: SUBSCRIBER_LIST_ITEM_COLLECTION,
            subject: subjectDid,
            list: config.subscriberListUri,
            createdAt: new Date().toISOString(),
          },
        },
      )
      return {
        rkey,
        uri: result.uri ||
          `at://${config.issuerDid}/${SUBSCRIBER_LIST_ITEM_COLLECTION}/${rkey}`,
      }
    },
    async listItems() {
      const items: ListItem[] = []
      let cursor: string | undefined
      for (let page = 0; page < MAX_LIST_PAGES; page++) {
        const result = await query<{
          records?: { uri: string; value?: Record<string, unknown> }[]
          cursor?: string
        }>('com.atproto.repo.listRecords', {
          repo: config.issuerDid,
          collection: SUBSCRIBER_LIST_ITEM_COLLECTION,
          limit: '100',
          ...(cursor ? { cursor } : {}),
        })
        for (const record of result.records ?? []) {
          const value = record.value ?? {}
          if (
            typeof value.subject !== 'string' || typeof value.list !== 'string'
          ) {
            continue
          }
          items.push({
            rkey: record.uri.split('/').pop()!,
            subject: value.subject,
            list: value.list,
            createdAt: typeof value.createdAt === 'string'
              ? value.createdAt
              : undefined,
          })
        }
        cursor = result.cursor
        if (!cursor || !result.records?.length) {
          return { items, complete: true }
        }
      }
      return { items, complete: false }
    },
    async remove(subjectDid, knownRkey) {
      const rkey = knownRkey ||
        (await grantRkey(config.subscriberListUri, subjectDid))
      try {
        await authed('com.atproto.repo.deleteRecord', {
          repo: config.issuerDid,
          collection: SUBSCRIBER_LIST_ITEM_COLLECTION,
          rkey,
        })
      } catch (error) {
        if (
          error instanceof PdsError &&
          (error.error === 'RecordNotFound' || error.status === 404)
        ) {
          return
        }
        throw error
      }
    },
  }
}
