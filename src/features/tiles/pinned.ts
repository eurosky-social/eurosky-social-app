import {useSyncExternalStore} from 'react'

import {device} from '#/storage'
import {stopMini} from './player'

/**
 * The minis someone has pinned to the side column of a wide window,
 * where they stay within reach, and can be played, beside whatever page is
 * open.
 *
 * Kept on the device and nowhere else, like the order of the Minis tab
 * (`recent.ts`): an install is a public record, and what someone keeps at
 * hand is not anyone else's to read.
 */
export const MAX_PINNED = 10

const listeners = new Set<() => void>()
let cached: string[] | undefined

function read(): string[] {
  try {
    const pinned = device.get(['pinnedTiles'])
    return Array.isArray(pinned)
      ? pinned.filter(uri => typeof uri === 'string')
      : []
  } catch {
    return []
  }
}

/** The pinned minis, by at-URI, in the order they are shown. */
export function pinnedTiles(): string[] {
  cached ??= read()
  return cached
}

function write(next: string[]) {
  cached = next
  try {
    device.set(['pinnedTiles'], next)
  } catch {
    // Storage that cannot be written only costs the pins of the next visit.
  }
  listeners.forEach(listener => listener())
}

/**
 * Pins a mini, under the ones already pinned. False when it is not pinned
 * because the column is full (`MAX_PINNED`).
 */
export function pinTile(uri: string): boolean {
  const pinned = pinnedTiles()
  if (pinned.includes(uri)) return true
  if (pinned.length >= MAX_PINNED) return false
  write([...pinned, uri])
  return true
}

/**
 * Unpins a mini, and stops it if it plays: a mini that plays, in the column
 * or detached in its window, belongs to its row, and has nowhere to go back
 * to once that is gone.
 */
export function unpinTile(uri: string) {
  stopMini(uri)
  const pinned = pinnedTiles()
  if (pinned.includes(uri)) write(pinned.filter(other => other !== uri))
}

/**
 * Moves a pinned mini to the place another one holds, which then sits just
 * after it if the move was upwards and just before it if downwards.
 */
export function movePinnedTile(uri: string, to: string) {
  const pinned = pinnedTiles()
  const from = pinned.indexOf(uri)
  const target = pinned.indexOf(to)
  if (from < 0 || target < 0 || from === target) return
  const next = pinned.filter(other => other !== uri)
  next.splice(target, 0, uri)
  write(next)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The pinned minis, kept current as they are pinned and unpinned. */
export function usePinnedTiles(): string[] {
  return useSyncExternalStore(subscribe, pinnedTiles, pinnedTiles)
}
