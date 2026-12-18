import * as Location from 'expo-location'

import {type Permission, type PositionResult} from './types'

export * from './types'

/** Phones can always be asked; the OS decides. */
export function canLocate() {
  return true
}

/** What the phone allows, without asking. */
export async function permission(): Promise<Permission> {
  try {
    const current = await Location.getForegroundPermissionsAsync()
    if (current.granted) return 'granted'
    return current.canAskAgain ? 'prompt' : 'denied'
  } catch {
    return 'unknown'
  }
}

/**
 * The phone's position. The OS asks the reader first unless they allowed it
 * before, so call this only when the reader asked, or when it is allowed.
 * The OS geocoder is not used: it would send the position to a server.
 */
export async function getPosition(): Promise<PositionResult> {
  try {
    const answer = await Location.requestForegroundPermissionsAsync()
    if (!answer.granted) return {status: 'denied'}
    if (!(await Location.hasServicesEnabledAsync())) {
      return {status: 'unavailable'}
    }
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Low,
    })
    return {
      status: 'found',
      lat: position.coords.latitude,
      lon: position.coords.longitude,
      accuracy: position.coords.accuracy ?? undefined,
    }
  } catch {
    return {status: 'unavailable'}
  }
}
