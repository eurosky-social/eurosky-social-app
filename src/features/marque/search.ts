/**
 * Turning what the user typed into the domains to check. Marque prices by TLD
 * and checks names in batches, so a search is the typed name tried against the
 * offered TLDs a page at a time, most relevant first.
 */
import {type TldPricing} from './api/partner'

/** Marque's own search shows this many results first, then pages of ten. */
const FIRST_PAGE_SIZE = 15
const PAGE_SIZE = 10

/**
 * Split input like `Alice` or `alice.dev` into the name to register and the
 * TLD asked for, if any. The TLD keeps its leading dot, as in Marque's pricing.
 */
export function parseSearch(input: string): {name: string; tld?: string} {
  const raw = input.trim().toLowerCase().replace(/\s+/g, '').replace(/^@/, '')
  const dot = raw.indexOf('.')
  if (dot < 0) return {name: raw}
  return {name: raw.slice(0, dot), tld: raw.slice(dot)}
}

/** TLDs in display order: the one asked for, then popular ones, then A-Z. */
export function rankTlds(tlds: TldPricing[], requestedTld?: string): string[] {
  return [...tlds]
    .sort((a, b) => {
      if (a.tld === requestedTld) return -1
      if (b.tld === requestedTld) return 1
      if (!!a.popular !== !!b.popular) return a.popular ? -1 : 1
      return a.tld.localeCompare(b.tld)
    })
    .map(({tld}) => tld)
}

/** The slice of `ranked` shown on a 1-based page. Empty past the last page. */
export function pageOfTlds(ranked: string[], page: number): string[] {
  if (page <= 1) return ranked.slice(0, FIRST_PAGE_SIZE)
  const start = FIRST_PAGE_SIZE + (page - 2) * PAGE_SIZE
  return ranked.slice(start, start + PAGE_SIZE)
}
