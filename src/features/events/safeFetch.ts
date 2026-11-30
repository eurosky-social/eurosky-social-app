import {fetch as expoFetch} from 'expo/fetch'

/*
 * Requests to hosts named by data on the network: a host's PDS and did:web
 * documents, which anyone can point anywhere, and the events index. Native
 * fetch has no CORS and the browser lets pages reach localhost, so these are
 * kept to public HTTPS hosts, never follow redirects, time out, and read at
 * most a capped number of bytes. `expo/fetch` is the platform fetch on web;
 * on native it is the one that honours `redirect` and streams bodies.
 */

/** Per-request timeout. */
export const SAFE_FETCH_TIMEOUT_MS = 6e3

/** Default cap on a response body. */
export const SAFE_FETCH_MAX_BYTES = 256 * 1024

export class SafeFetchError extends Error {
  constructor(
    message: string,
    public reason: 'unsafe_url' | 'too_large' | 'timeout',
  ) {
    super(message)
    this.name = 'SafeFetchError'
  }
}

const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/

/**
 * Whether `hostname` is a public DNS name: no IP literals, no single-label
 * names, nothing under `localhost`, `.local` or `.internal`. Expects the
 * hostname as `URL` normalises it, so numeric forms like `0x7f.1` have become
 * dotted IPv4 already.
 */
export function isPublicHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (!host || host.startsWith('[') || host.includes(':')) return false
  if (IPV4_RE.test(host)) return false
  if (!/^[a-z0-9.-]+$/.test(host)) return false
  const labels = host.split('.')
  if (labels.length < 2 || labels.some(label => !label)) return false
  const tld = labels[labels.length - 1]
  // A numeric last label is how URL reads an IPv4 address in another form.
  if (/^\d+$/.test(tld) || /^0x/.test(tld)) return false
  return !['localhost', 'local', 'internal', 'arpa', 'test'].includes(tld)
}

/**
 * The URL, normalised, when it is `https:` on a public hostname with no
 * credentials or port; otherwise undefined.
 */
export function toSafeUrl(value: string): URL | undefined {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) {
    return undefined
  }
  return isPublicHostname(url.hostname) ? url : undefined
}

/**
 * A service base URL from untrusted data, such as a DID document's PDS
 * endpoint: a safe URL with no query or fragment. Returns it normalised,
 * without a trailing slash.
 */
export function toSafeServiceUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const url = toSafeUrl(value)
  if (!url || url.search || url.hash) return undefined
  return url.href.replace(/\/+$/, '')
}

/**
 * An abort signal that fires when `signal` does or after `ms`, whichever is
 * first. `AbortSignal.any` isn't on every engine the app runs on.
 */
export function withTimeout(signal: AbortSignal | undefined, ms: number) {
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort)
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new SafeFetchError('Request timed out', 'timeout'))
  }, ms)
  return {
    signal: controller.signal,
    isTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
    },
  }
}

type Fetch = (
  url: string,
  init: RequestInit,
) => Promise<{
  ok: boolean
  status: number
  statusText: string
  headers: Headers
  body: ReadableStream<Uint8Array> | null
  arrayBuffer(): Promise<ArrayBuffer>
}>

async function readCapped(
  res: Awaited<ReturnType<Fetch>>,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const tooLarge = () =>
    new SafeFetchError('Response is too large', 'too_large')
  const declared = Number(res.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge()

  if (!res.body?.getReader) {
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length > maxBytes) throw tooLarge()
    return bytes
  }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      void reader.cancel().catch(() => {})
      throw tooLarge()
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(new ArrayBuffer(size))
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

export type SafeFetchOptions = {
  timeoutMs?: number
  maxBytes?: number
  /** For tests. */
  fetch?: Fetch
}

/**
 * Creates a `fetch` for untrusted hosts; see the top of this file. Its
 * responses are buffered, so their size is known before anything parses
 * them. Requests carry no cookies.
 */
export function createSafeFetch({
  timeoutMs = SAFE_FETCH_TIMEOUT_MS,
  maxBytes = SAFE_FETCH_MAX_BYTES,
  fetch = expoFetch,
}: SafeFetchOptions = {}): typeof globalThis.fetch {
  return async (input, init) => {
    const href =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : input.url
    const url = toSafeUrl(href)
    if (!url) {
      throw new SafeFetchError(`Refusing to fetch ${href}`, 'unsafe_url')
    }
    const timeout = withTimeout(init?.signal ?? undefined, timeoutMs)
    try {
      const res = await fetch(url.href, {
        method: init?.method ?? 'GET',
        headers: init?.headers,
        body: init?.body,
        signal: timeout.signal,
        redirect: 'error',
        credentials: 'omit',
      })
      const bytes = await readCapped(res, maxBytes)
      // The body is decoded already, so these no longer describe it.
      const headers = new Headers(res.headers)
      headers.delete('content-length')
      headers.delete('content-encoding')
      /*
       * Decoded here, as UTF-8: React Native's Response (whatwg-fetch) reads
       * a byte body as Latin-1, which garbles anything outside ASCII.
       */
      const body = [204, 205, 304].includes(res.status)
        ? null
        : new TextDecoder().decode(bytes)
      return new Response(body, {
        status: res.status,
        statusText: res.statusText,
        headers,
      })
    } catch (e) {
      if (timeout.isTimedOut()) {
        throw new SafeFetchError(`Timed out fetching ${url.href}`, 'timeout')
      }
      throw e
    } finally {
      timeout.cleanup()
    }
  }
}
