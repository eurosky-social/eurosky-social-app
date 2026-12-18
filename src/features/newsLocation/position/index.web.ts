import {type Permission, type PositionResult} from './types'

export * from './types'

/** How long the browser has to find the position once allowed. */
const POSITION_TIMEOUT_MS = 15000
/** A position this recent is good enough: the weather does not need more. */
const MAX_AGE_MS = 10 * 60 * 1000

/**
 * Whether this browser can give a location at all: it has geolocation, and
 * the page is secure (browsers refuse it on plain http).
 */
export function canLocate() {
  return (
    typeof navigator !== 'undefined' &&
    !!navigator.geolocation &&
    (typeof window === 'undefined' || window.isSecureContext !== false)
  )
}

/** What the browser allows, without asking. */
export async function permission(): Promise<Permission> {
  try {
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      return 'unknown'
    }
    const status = await navigator.permissions.query({name: 'geolocation'})
    return status.state
  } catch {
    return 'unknown'
  }
}

/**
 * The device's position. The browser asks the reader first unless they
 * allowed it before, so call this only when the reader asked, or when it is
 * already allowed.
 */
export function getPosition(): Promise<PositionResult> {
  return new Promise(resolve => {
    if (!canLocate()) {
      resolve({status: 'unsupported'})
      return
    }
    navigator.geolocation.getCurrentPosition(
      position => {
        resolve({
          status: 'found',
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy || undefined,
        })
      },
      error => {
        if (error.code === error.PERMISSION_DENIED) {
          /*
           * Closing the browser's question also ends here, but leaves it
           * askable, so only a real refusal counts as blocked.
           */
          void permission().then(state =>
            resolve(
              state === 'denied' ? {status: 'denied'} : {status: 'dismissed'},
            ),
          )
        } else if (error.code === error.TIMEOUT) {
          resolve({status: 'timeout'})
        } else {
          resolve({status: 'unavailable'})
        }
      },
      {
        enableHighAccuracy: false,
        timeout: POSITION_TIMEOUT_MS,
        maximumAge: MAX_AGE_MS,
      },
    )
  })
}
