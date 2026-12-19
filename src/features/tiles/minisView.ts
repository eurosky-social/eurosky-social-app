import {useSyncExternalStore} from 'react'

/**
 * Which of its two faces the Minis page shows, when that is chosen from
 * somewhere other than the page: the side menu of the experimental web
 * build lists the first few of your minis and links to the rest.
 *
 * `discover` is the page as it opens: what there is to find. `yours` is the
 * minis you have installed or added, all of them, and nothing else.
 *
 * Kept for as long as the page is open and no longer.
 */
export type MinisView = 'discover' | 'yours'

let view: MinisView = 'discover'

const listeners = new Set<() => void>()

/** The face the Minis page shows. */
export function minisView(): MinisView {
  return view
}

/** Chooses the face the Minis page shows. */
export function setMinisView(next: MinisView) {
  if (next === view) return
  view = next
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The face the Minis page shows, kept current as it is chosen. */
export function useMinisView(): MinisView {
  return useSyncExternalStore(subscribe, minisView, minisView)
}
