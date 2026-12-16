import {useSyncExternalStore} from 'react'

import {device} from '#/storage'
import {type AppMini, listedOfficialMinis, type OfficialMini} from './official'

/**
 * The official minis someone has added to their own, so that Journeys,
 * Unpacked and Weather sit among "Your minis" like an installed tile.
 *
 * An installed tile is a record in the account's repo that points at the
 * tile's record. An official mini is a part of this app and has no record
 * to point at, so adding one is kept on the device. It does not follow the
 * account to another device.
 */
const listeners = new Set<() => void>()
let cached: string[] | undefined

function read(): string[] {
  try {
    const added = device.get(['addedOfficialMinis'])
    return Array.isArray(added)
      ? added.filter(id => typeof id === 'string')
      : []
  } catch {
    return []
  }
}

/** The ids added, the latest first. */
export function addedOfficialMiniIds(): string[] {
  cached ??= read()
  return cached
}

function write(next: string[]) {
  cached = next
  try {
    device.set(['addedOfficialMinis'], next)
  } catch {
    // Storage that cannot be written only costs the list of the next visit.
  }
  listeners.forEach(listener => listener())
}

export function addOfficialMini(id: string) {
  const added = addedOfficialMiniIds()
  if (!added.includes(id)) write([id, ...added])
}

/** Takes an official mini out of "Your minis". */
export function removeOfficialMini(id: string) {
  const added = addedOfficialMiniIds()
  if (added.includes(id)) write(added.filter(other => other !== id))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The official minis added, as this build lists them: one that the build
 * no longer shows is left out, and comes back if it is shown again.
 */
export function useAddedOfficialMinis(): AppMini[] {
  const ids = useSyncExternalStore(
    subscribe,
    addedOfficialMiniIds,
    addedOfficialMiniIds,
  )
  const listed = listedOfficialMinis().filter(canAddOfficialMini)
  return ids.flatMap(id => listed.find(mini => mini.id === id) ?? [])
}

/**
 * Whether an official mini can be added. One that is a tile (the advent
 * calendar) is installed as any tile is, and is left out here so that it is
 * not listed twice.
 */
export function canAddOfficialMini(mini: OfficialMini): mini is AppMini {
  return mini.kind !== 'tile'
}
