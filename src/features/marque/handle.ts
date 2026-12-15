/**
 * Helpers for using a Marque domain, or a name under it, as an atproto handle.
 */

const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/
const MAX_LABEL_LENGTH = 63
const MAX_HANDLE_LENGTH = 253

/** Lowercase a handle and drop a leading `@`. */
export function normalizeHandle(handle: string) {
  return handle.trim().toLowerCase().replace(/^@/, '')
}

/** Lowercase user input for a subdomain and drop stray leading/trailing dots. */
export function normalizeSubdomain(subdomain: string) {
  return subdomain
    .trim()
    .toLowerCase()
    .replace(/^\.+|\.+$/g, '')
}

/** The handle for a domain, optionally under a subdomain of it. */
export function composeHandle(subdomain: string, domain: string) {
  const prefix = normalizeSubdomain(subdomain)
  return prefix ? `${prefix}.${domain}` : domain
}

/** An empty subdomain is valid: it means the bare domain is the handle. */
export function isValidSubdomain(subdomain: string, domain: string) {
  const prefix = normalizeSubdomain(subdomain)
  if (!prefix) return true
  return (
    composeHandle(prefix, domain).length <= MAX_HANDLE_LENGTH &&
    prefix
      .split('.')
      .every(label => label.length <= MAX_LABEL_LENGTH && LABEL.test(label))
  )
}

/**
 * The longest of `domains` that `handle` is, or sits under. Longest wins so a
 * handle under `blog.alice.com` is matched to that zone rather than to
 * `alice.com` when the account owns both.
 */
export function findDomainForHandle<T extends {domain: string}>(
  domains: T[],
  handle: string,
): T | undefined {
  const normalized = normalizeHandle(handle)
  return domains
    .filter(
      ({domain}) => normalized === domain || normalized.endsWith(`.${domain}`),
    )
    .sort((a, b) => b.domain.length - a.domain.length)[0]
}

/**
 * Name of the `_atproto` TXT entry that verifies `handle`, relative to the
 * zone of `domain` (which must be the handle itself or a parent of it).
 */
export function atprotoTxtName(handle: string, domain: string) {
  const normalized = normalizeHandle(handle)
  const prefix =
    normalized === domain ? '' : normalized.slice(0, -`.${domain}`.length)
  return prefix ? `_atproto.${prefix}` : '_atproto'
}
