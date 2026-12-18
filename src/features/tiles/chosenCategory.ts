import {useSyncExternalStore} from 'react'

/**
 * The category the Minis tab shows, when it is chosen from somewhere other
 * than the tab itself: the side menu of the experimental web build lists
 * the categories, in place of the row of chips at the top of the tab.
 *
 * Kept for as long as the page is open and no longer. Undefined is the
 * whole tab.
 */
let chosen: string | undefined

const listeners = new Set<() => void>()

/** The chosen category, by its id. */
export function chosenCategory(): string | undefined {
  return chosen
}

/** Chooses a category, or the whole tab with undefined. */
export function chooseCategory(id: string | undefined) {
  if (id === chosen) return
  chosen = id
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The chosen category, kept current as it is chosen. */
export function useChosenCategory(): string | undefined {
  return useSyncExternalStore(subscribe, chosenCategory, chosenCategory)
}
