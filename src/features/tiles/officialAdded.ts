import {useSyncExternalStore} from 'react'

import {EXPERIMENTAL_WEB_ENABLED} from '#/features/experimentalWeb/config'
import {device} from '#/storage'
import {type AppMini, listedOfficialMinis, type OfficialMini} from './official'
import {unpinTile} from './pinned'

/**
 * The official minis someone has added to their own, so that Journeys,
 * Unpacked and Weather sit among "Your minis" and can be pinned to the side
 * column like an installed tile.
 *
 * An installed tile is a record in the account's repo that points at the
 * tile's record. An official mini is a part of this app and has no record
 * to point at, so adding one is kept on the device, like the pins
 * (`pinned.ts`). It does not follow the account to another device.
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

/** Takes an official mini out of "Your minis", and out of the column. */
export function removeOfficialMini(id: string) {
  const added = addedOfficialMiniIds()
  if (added.includes(id)) write(added.filter(other => other !== id))
  unpinTile(officialPinKey(id))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const NONE: AppMini[] = []

/**
 * The official minis added, as this build lists them: one that the build
 * no longer shows is left out, and comes back if it is shown again.
 *
 * Outside the experimental web build there are none to add, and nothing is
 * read or subscribed to. The switch is fixed for the life of the bundle, so
 * the choice is made once and the hooks called never change.
 */
export const useAddedOfficialMinis: () => AppMini[] = EXPERIMENTAL_WEB_ENABLED
  ? useAddedOfficialMinisFromDevice
  : () => NONE

function useAddedOfficialMinisFromDevice(): AppMini[] {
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

const PIN_PREFIX = 'official:'

/**
 * What a pinned official mini is kept as among the pins, which are
 * otherwise at-URIs of tiles.
 */
export function officialPinKey(id: string): string {
  return `${PIN_PREFIX}${id}`
}

/** The id of the official mini a pin names, if it names one. */
export function officialIdFromPinKey(key: string): string | undefined {
  return key.startsWith(PIN_PREFIX) ? key.slice(PIN_PREFIX.length) : undefined
}

/** The official mini a pin names, if it names one this build shows. */
export function officialMiniOfPin(key: string): AppMini | undefined {
  const id = officialIdFromPinKey(key)
  if (id === undefined) return undefined
  return listedOfficialMinis()
    .filter(canAddOfficialMini)
    .find(mini => mini.id === id)
}
