/*
 * The news service rejects a whole request when one value in it is unknown
 * or malformed (EUR-806), so everything Today sends from the reader's
 * preferences is checked against what the service serves first. A value it
 * does not know is dropped, not sent.
 */

/** ISO 3166-1 alpha-2, as the service writes it: two lower-case letters. */
export function countryCode(value: string | undefined): string | undefined {
  const code = value?.trim().toLowerCase()
  return code && /^[a-z]{2}$/.test(code) ? code : undefined
}

/**
 * The reader's languages as the service reads them: ISO 639-1, lower case,
 * without a region (`en-GB` is `en`), each once, in the reader's order.
 */
export function newsLanguages(languages: readonly string[]): string[] {
  const out: string[] = []
  for (const language of languages) {
    const code = language.trim().toLowerCase().split(/[-_]/)[0]
    if (/^[a-z]{2,3}$/.test(code) && !out.includes(code)) out.push(code)
  }
  return out
}

/** The reader's topics the service has a theme for, in the reader's order. */
export function knownTopics(
  topics: readonly string[],
  themeSlugs: readonly string[],
): string[] {
  return topics.filter(slug => themeSlugs.includes(slug))
}

/**
 * The publications the reader follows that the service reads, by DID and
 * sorted, so the list (and the query key) is stable. None until the
 * service's outlets have loaded.
 */
export function knownOutlets(
  followedDids: readonly string[],
  outletDids: readonly (string | null)[] | undefined,
): string[] {
  if (!outletDids) return []
  const known = new Set(outletDids.filter((did): did is string => !!did))
  return [...new Set(followedDids)].filter(did => known.has(did)).sort()
}
