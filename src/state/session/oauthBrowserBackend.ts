/**
 * Eurosky fork: browser backing for the confidential prod OAuth client.
 *
 * The turnkey `BrowserOAuthClient` is public-only (it hardcodes
 * `keyset: undefined`), so the confidential path uses the base
 * `OAuthClient`, which needs an explicit `runtimeImplementation` +
 * `stateStore` + `sessionStore`. `@atproto/oauth-client-browser` does NOT
 * re-export its own runtime/db (its package `exports` map is `"."`-only),
 * so we reimplement the minimal pieces here using only public API. This is
 * preferable to deep dist imports: zero extra upstream merge surface, no
 * `exports`-map fragility.
 *
 * Security-critical: the DPoP key is a non-extractable WebCrypto key. It is
 * structured-cloned into IndexedDB as a `CryptoKeyPair` and rehydrated via
 * `WebcryptoKey.fromKeypair`. It is NEVER JSON/localStorage serialized -
 * that non-extractability is the token-theft resistance the whole design
 * relies on, so the stores must be IndexedDB-backed.
 */
import {type Key} from '@atproto/jwk'
import {WebcryptoKey} from '@atproto/jwk-webcrypto'
import {
  type RuntimeImplementation,
  type SessionStore,
  type StateStore,
} from '@atproto/oauth-client'

import {logger} from '#/logger'
import {describeOAuthError} from './oauth-logging'

// -- Runtime -----------------------------------------------------------------

const requestLock: RuntimeImplementation['requestLock'] =
  typeof navigator !== 'undefined' && navigator.locks?.request
    ? (name, fn) =>
        navigator.locks.request(name, {mode: 'exclusive'}, async () => fn())
    : undefined

/**
 * Mirrors @atproto/oauth-client-browser's BrowserRuntimeImplementation using
 * only public API (`WebcryptoKey` from @atproto/jwk-webcrypto + WebCrypto).
 * `createKey` produces non-extractable keys (DPoP theft resistance).
 */
export function createEuroskyOAuthRuntime(): RuntimeImplementation {
  if (typeof crypto !== 'object' || !crypto?.subtle) {
    throw new Error(
      'WebCrypto with SubtleCrypto is required (load the page over HTTPS).',
    )
  }
  return {
    createKey: algs => WebcryptoKey.generate(algs),
    getRandomValues: len => crypto.getRandomValues(new Uint8Array(len)),
    async digest(data, {name}) {
      // Normalize to a concrete ArrayBuffer-backed view for TS 6 BufferSource.
      const digestInput = Uint8Array.from(data)
      const buf = await crypto.subtle.digest(
        `SHA-${name.slice(3)}`,
        digestInput,
      )
      return new Uint8Array(buf)
    },
    requestLock,
  }
}

// -- IndexedDB key/value -----------------------------------------------------

const DB_NAME = '@eurosky/oauth'
const DB_VERSION = 1
const STORES = ['state', 'session'] as const
type StoreName = (typeof STORES)[number]

let dbPromise: Promise<IDBDatabase> | undefined

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'))
  })
  return dbPromise
}

function tx<T>(
  store: StoreName,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    db =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode)
        const req = fn(t.objectStore(store))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () =>
          reject(req.error ?? new Error('IndexedDB request failed'))
      }),
  )
}

// -- DPoP key (de)serialization ---------------------------------------------

type EncodedKey = {keyId: string; keyPair: CryptoKeyPair}

function encodeKey(key: Key): EncodedKey {
  if (!(key instanceof WebcryptoKey) || !key.kid) {
    throw new Error(
      'oauth: expected a WebcryptoKey with a kid for the DPoP key',
    )
  }
  return {keyId: key.kid, keyPair: key.cryptoKeyPair}
}

function decodeKey(encoded: EncodedKey): Promise<WebcryptoKey> {
  return WebcryptoKey.fromKeypair(encoded.keyPair, encoded.keyId)
}

/**
 * LOW-2: abandoned sign-ins leave a `state` record (PKCE verifier + a DPoP
 * key) behind forever. State is short-lived (authorize -> callback is a few
 * minutes); expire it. Sessions must NOT expire (the whole point of
 * confidential is long-lived sessions), so this is opt-in per store.
 */
const STATE_TTL_MS = 15 * 60 * 1000

/** Best-effort sweep of expired records (fire-and-forget; never throws). */
async function pruneExpired(store: StoreName, ttlMs: number): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>(resolve => {
      const t = db.transaction(store, 'readwrite')
      const os = t.objectStore(store)
      const cutoff = Date.now() - ttlMs
      const req = os.openCursor()
      req.onsuccess = () => {
        const cur = req.result
        if (!cur) return
        const v = cur.value as {__storedAt?: number} | undefined
        if (v && typeof v.__storedAt === 'number' && v.__storedAt < cutoff) {
          cur.delete()
        }
        cur.continue()
      }
      t.oncomplete = () => resolve()
      t.onerror = () => resolve()
      t.onabort = () => resolve()
    })
  } catch {
    // best effort only
  }
}

/** Report store read/write failures before rethrowing them unchanged. */
function logStoreError(
  op: 'get' | 'set',
  store: StoreName,
  error: unknown,
): void {
  logger.error('oauth: store operation failed', {
    op,
    store,
    ...describeOAuthError(error),
  })
}

/**
 * Generic IndexedDB-backed SimpleStore whose value carries a `dpopKey` Key
 * that must be encoded/decoded around the structured-clone boundary. All
 * other fields (tokenSet, iss, verifier, appState, authMethod) are plain
 * structured-cloneable data and pass through untouched. When `ttlMs` is set,
 * records carry a `__storedAt` stamp and expire lazily on read.
 */
function createKeyStore<V extends {dpopKey: Key}>(
  store: StoreName,
  ttlMs?: number,
) {
  if (ttlMs) void pruneExpired(store, ttlMs)
  type Stored = Omit<V, 'dpopKey'> & {
    dpopKey: EncodedKey
    __storedAt?: number
  }
  // Standalone fns (not `this`) so the store survives method destructuring.
  const del = (key: string): Promise<void> =>
    tx(store, 'readwrite', s => s.delete(key)).then(() => undefined)
  return {
    async get(key: string): Promise<V | undefined> {
      try {
        const stored = await tx<Stored | undefined>(store, 'readonly', s =>
          s.get(key),
        )
        if (!stored) return undefined
        const {dpopKey, __storedAt, ...rest} = stored
        if (
          ttlMs &&
          (typeof __storedAt !== 'number' || Date.now() - __storedAt > ttlMs)
        ) {
          await del(key)
          return undefined
        }
        return {...rest, dpopKey: await decodeKey(dpopKey)} as unknown as V
      } catch (err) {
        logStoreError('get', store, err)
        throw err
      }
    },
    async set(key: string, value: V): Promise<void> {
      try {
        const {dpopKey, ...rest} = value
        const encoded: Stored = {
          ...rest,
          dpopKey: encodeKey(dpopKey),
          ...(ttlMs ? {__storedAt: Date.now()} : {}),
        }
        await tx(store, 'readwrite', s => s.put(encoded, key))
      } catch (err) {
        logStoreError('set', store, err)
        throw err
      }
    },
    del,
    async clear(): Promise<void> {
      await tx(store, 'readwrite', s => s.clear())
    },
  }
}

export function createOAuthStateStore(): StateStore {
  return createKeyStore<Parameters<StateStore['set']>[1]>('state', STATE_TTL_MS)
}

export function createOAuthSessionStore(): SessionStore {
  return createKeyStore<Parameters<SessionStore['set']>[1]>('session')
}

const METADATA_CACHE_PREFIX = '@eurosky/oauth-metadata:'
const METADATA_TTL_MS = 24 * 60 * 60 * 1000

/**
 * Server metadata cached in localStorage, so a page load does not refetch it
 * from a distant server before the session can resume. The servers send no
 * cache headers, and the library default only keeps it in memory for a minute.
 */
export function createPersistentMetadataCache<V extends NonNullable<unknown>>(
  name: string,
) {
  const storageKey = (key: string) => `${METADATA_CACHE_PREFIX}${name}:${key}`
  return {
    get(key: string): V | undefined {
      try {
        const raw = localStorage.getItem(storageKey(key))
        if (!raw) return undefined
        const {storedAt, value} = JSON.parse(raw) as {
          storedAt: number
          value: V
        }
        if (Date.now() - storedAt > METADATA_TTL_MS) {
          localStorage.removeItem(storageKey(key))
          return undefined
        }
        return value
      } catch {
        return undefined
      }
    },
    set(key: string, value: V): void {
      try {
        localStorage.setItem(
          storageKey(key),
          JSON.stringify({storedAt: Date.now(), value}),
        )
      } catch {}
    },
    del(key: string): void {
      try {
        localStorage.removeItem(storageKey(key))
      } catch {}
    },
  }
}

/** Drops all persisted server metadata, so the next attempt refetches it. */
export function clearPersistentMetadataCaches(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(METADATA_CACHE_PREFIX)) localStorage.removeItem(key)
    }
  } catch {}
}
