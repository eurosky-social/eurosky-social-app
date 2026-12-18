import {useSyncExternalStore} from 'react'

import {PRODUCT} from '#/config/product'

/**
 * Everyone using Mu News gets the dev panel, signed in or not (Barry,
 * 2026-12-18). It is temporary: EUR-871 removes it before release.
 */
export function useDevPanelAllowed() {
  return PRODUCT.id === 'news'
}

export type DevPanelTab = 'actions' | 'console'

type PanelState = {open: boolean; tab: DevPanelTab}

/** Kept in the browser, so the panel stays open across reloads. */
const STORAGE_KEY = 'muNewsDevPanel'

function load(): PanelState {
  try {
    const saved = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? 'null',
    ) as Partial<PanelState> | null
    return {
      open: saved?.open === true,
      tab: saved?.tab === 'console' ? 'console' : 'actions',
    }
  } catch {
    return {open: false, tab: 'actions'}
  }
}

let state: PanelState = load()
const listeners = new Set<() => void>()

function set(change: Partial<PanelState>) {
  state = {...state, ...change}
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {}
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether the panel is open, which tab it shows, and ways to change both. */
export function useDevPanelState() {
  const current = useSyncExternalStore(subscribe, () => state)
  return {
    ...current,
    toggle: () => set({open: !state.open}),
    close: () => set({open: false}),
    setTab: (tab: DevPanelTab) => set({tab}),
  }
}
