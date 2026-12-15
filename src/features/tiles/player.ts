import {useSyncExternalStore} from 'react'

/**
 * The pinned mini that is playing, on the web: which one, and whether it
 * sits in the right column or in a window of its own over the page.
 *
 * A frame that is moved in the document starts again, and a game would be
 * lost with it. So the mini that plays is drawn in one place for as long as
 * it plays (`components/MiniPlayer`, at the top of the shell), and is only
 * ever laid over where it belongs: the room its row keeps for it in the
 * column (`setSlot`), or its window. Going from one to the other is a
 * change of position, and the mini runs on.
 *
 * One plays at a time, so that a column of minis is not a column of
 * downloads and sounds.
 */
export type MiniPlace = 'column' | 'window'

export type PlayerState = {
  /** The pin key of the mini that plays (`pinned.ts`); undefined for none. */
  key: string | undefined
  place: MiniPlace
  /** The element in the column the mini is laid over. */
  slot: HTMLElement | undefined
  /** How tall the mini is in the column, for its row to keep that room. */
  height: number
  /** Whether the column is on this page, for a window to go back to. */
  column: boolean
}

const IDLE: PlayerState = {
  key: undefined,
  place: 'column',
  slot: undefined,
  height: 0,
  column: false,
}

let state = IDLE
const listeners = new Set<() => void>()

function set(change: Partial<PlayerState>) {
  const next = {...state, ...change}
  const keys = Object.keys(change) as (keyof PlayerState)[]
  if (keys.every(key => Object.is(next[key], state[key]))) return
  state = next
  listeners.forEach(listener => listener())
}

export function playerState(): PlayerState {
  return state
}

/** Plays a pinned mini, in the place of the one that plays, if one does. */
export function playMini(key: string, place: MiniPlace = 'column') {
  set(key === state.key ? {place} : {key, place, height: 0})
}

/** Stops the mini that plays, or only the one named, if it is that one. */
export function stopMini(key?: string) {
  if (key !== undefined && key !== state.key) return
  set({key: undefined, place: 'column', height: 0})
}

/**
 * The column's room for the mini that plays, as it comes and goes. A mini
 * playing in the column stops when the column is gone (a page without one,
 * a window made narrow): there is nowhere left to see it. The column may
 * only be drawn anew, so it is given a moment first.
 */
export function setSlot(slot: HTMLElement | undefined) {
  set({slot})
  if (slot) return
  setTimeout(() => {
    if (!state.slot && state.place === 'column') stopMini()
  }, 50)
}

export function setColumn(column: boolean) {
  set({column})
}

export function setSlotHeight(height: number) {
  set({height})
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const serverState = () => IDLE

export function useMiniPlayer(): PlayerState {
  return useSyncExternalStore(subscribe, playerState, serverState)
}
