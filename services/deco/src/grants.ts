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

export async function stableRkey(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value),
  )
  const hex = [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
  return `sub-${hex}`
}

export function grantRkey(
  subscriberListUri: string,
  subjectDid: string,
): Promise<string> {
  return stableRkey(`${subscriberListUri}\n${subjectDid}`)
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

  async function refresh(current: Session): Promise<Session> {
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

  async function authed<T>(method: string, body: unknown): Promise<T> {
    let current = await getSession()
    try {
      return await request<T>(method, body, current.accessJwt)
    } catch (error) {
      if (!(error instanceof PdsError) || error.status !== 401) throw error
      current = await refresh(current)
      return request<T>(method, body, current.accessJwt)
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
