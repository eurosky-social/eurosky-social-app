import {useEffect, useState} from 'react'

import {
  locateCountry,
  locationAlreadyGranted,
  locationRefused,
} from '#/features/newsPreferences/locate'

/**
 * Where the reader is, for local news when they have not chosen a home and
 * for the weather. The app never asks for the location by itself: it uses
 * it silently only when the reader allowed it before, and otherwise offers a
 * button that asks (`ask`). Refused or unknown, both stay hidden.
 */
export type DeviceLocation =
  | {status: 'checking'}
  /** Not allowed yet: offer to ask. */
  | {status: 'askable'}
  | {status: 'asking'}
  | {status: 'found'; country: string}
  /** Refused, or the position matched no country we know. */
  | {status: 'unavailable'}

/* Found once a session, so every visit to Today does not locate again. */
let remembered: DeviceLocation | undefined

export function useDeviceLocation() {
  const [location, setLocation] = useState<DeviceLocation>(
    () => remembered ?? {status: 'checking'},
  )
  const settle = (next: DeviceLocation) => {
    if (next.status === 'found' || next.status === 'unavailable') {
      remembered = next
    }
    setLocation(next)
  }

  useEffect(() => {
    if (remembered) return
    let live = true
    void (async () => {
      if (await locationAlreadyGranted()) {
        const result = await locateCountry()
        if (live) {
          settle(
            result.status === 'found'
              ? {status: 'found', country: result.country}
              : {status: 'unavailable'},
          )
        }
      } else if (live) {
        settle(
          (await locationRefused())
            ? {status: 'unavailable'}
            : {status: 'askable'},
        )
      }
    })()
    return () => {
      live = false
    }
  }, [])

  /** Asks the browser or OS for the location: call only from a button. */
  const ask = async () => {
    setLocation({status: 'asking'})
    const result = await locateCountry()
    settle(
      result.status === 'found'
        ? {status: 'found', country: result.country}
        : {status: 'unavailable'},
    )
  }

  return {location, ask}
}
