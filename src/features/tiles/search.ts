import {useSyncExternalStore} from 'react'

/**
 * What is being searched for among the minis, when the search box is
 * somewhere other than the Minis tab itself: the experimental web build has
 * it in the bar across the top of the window, where it follows the tab.
 *
 * Kept for as long as the page is open and no longer.
 */
let query = ''

const listeners = new Set<() => void>()

/** What is being searched for, as typed. */
export function minisSearch(): string {
  return query
}

/** Sets what is being searched for; the empty string is no search. */
export function setMinisSearch(next: string) {
  if (next === query) return
  query = next
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** What is being searched for, kept current as it is typed. */
export function useMinisSearch(): string {
  return useSyncExternalStore(subscribe, minisSearch, minisSearch)
}
