import * as Location from 'expo-location'

import {IS_WEB} from '#/env'
import {isCountry} from './places'

/**
 * Finding the reader's country from where their device is, only when they
 * ask. Nothing here runs on its own: the browser or OS asks for permission
 * when `locateCountry` is called, and the position never leaves the device.
 *
 * HOOK(onboarding, EUR-778): the country comes from the nearest of a short
 * list of cities, which is right away from borders and can be wrong near
 * them. A real lookup (the OS geocoder on native, country shapes on web)
 * should replace `nearestCountry`.
 */

/** Cities as [country, latitude, longitude]. Dense in Europe, sparse elsewhere. */
const CITIES: readonly (readonly [string, number, number])[] = [
  ['at', 48.21, 16.37],
  ['at', 47.27, 11.39],
  ['at', 47.07, 15.44],
  ['at', 47.8, 13.04],
  ['be', 50.85, 4.35],
  ['be', 51.22, 4.4],
  ['be', 51.05, 3.72],
  ['be', 50.63, 5.57],
  ['bg', 42.7, 23.32],
  ['bg', 43.21, 27.91],
  ['bg', 42.15, 24.75],
  ['cy', 35.17, 33.36],
  ['cz', 50.08, 14.44],
  ['cz', 49.2, 16.61],
  ['cz', 49.82, 18.26],
  ['de', 52.52, 13.4],
  ['de', 53.55, 9.99],
  ['de', 48.14, 11.58],
  ['de', 50.94, 6.96],
  ['de', 50.11, 8.68],
  ['de', 48.78, 9.18],
  ['de', 51.34, 12.37],
  ['de', 51.05, 13.74],
  ['de', 52.37, 9.73],
  ['de', 51.51, 7.47],
  ['de', 49.45, 11.08],
  ['de', 54.32, 10.14],
  ['de', 49.24, 6.99],
  ['dk', 55.68, 12.57],
  ['dk', 56.16, 10.2],
  ['dk', 55.4, 10.39],
  ['ee', 59.44, 24.75],
  ['ee', 58.38, 26.72],
  ['es', 40.42, -3.7],
  ['es', 41.39, 2.17],
  ['es', 39.47, -0.38],
  ['es', 37.39, -5.98],
  ['es', 43.26, -2.93],
  ['es', 41.65, -0.89],
  ['es', 42.88, -8.54],
  ['es', 28.12, -15.43],
  ['fi', 60.17, 24.94],
  ['fi', 61.5, 23.76],
  ['fi', 65.01, 25.47],
  ['fr', 48.86, 2.35],
  ['fr', 45.76, 4.84],
  ['fr', 43.3, 5.37],
  ['fr', 43.6, 1.44],
  ['fr', 44.84, -0.58],
  ['fr', 47.22, -1.55],
  ['fr', 48.57, 7.75],
  ['fr', 50.63, 3.06],
  ['fr', 48.11, -1.68],
  ['fr', 43.7, 7.27],
  ['gb', 51.51, -0.13],
  ['gb', 53.48, -2.24],
  ['gb', 52.49, -1.89],
  ['gb', 55.95, -3.19],
  ['gb', 55.86, -4.25],
  ['gb', 51.48, -3.18],
  ['gb', 54.6, -5.93],
  ['gb', 53.8, -1.55],
  ['gb', 50.38, -4.14],
  ['gr', 37.98, 23.73],
  ['gr', 40.64, 22.94],
  ['gr', 35.34, 25.13],
  ['hr', 45.81, 15.98],
  ['hr', 43.51, 16.44],
  ['hr', 45.33, 14.44],
  ['hu', 47.5, 19.04],
  ['hu', 47.53, 21.63],
  ['hu', 46.25, 20.15],
  ['ie', 53.35, -6.26],
  ['ie', 51.9, -8.47],
  ['ie', 53.27, -9.05],
  ['it', 41.9, 12.5],
  ['it', 45.46, 9.19],
  ['it', 40.85, 14.27],
  ['it', 45.07, 7.69],
  ['it', 44.49, 11.34],
  ['it', 43.77, 11.26],
  ['it', 45.44, 12.32],
  ['it', 38.12, 13.36],
  ['it', 41.12, 16.87],
  ['it', 39.22, 9.12],
  ['lt', 54.69, 25.28],
  ['lt', 54.9, 23.89],
  ['lu', 49.61, 6.13],
  ['lv', 56.95, 24.11],
  ['lv', 55.87, 26.54],
  ['mt', 35.9, 14.51],
  ['nl', 52.37, 4.9],
  ['nl', 51.92, 4.48],
  ['nl', 52.08, 4.3],
  ['nl', 52.09, 5.12],
  ['nl', 51.44, 5.47],
  ['nl', 53.22, 6.57],
  ['nl', 50.85, 5.69],
  ['pl', 52.23, 21.01],
  ['pl', 50.06, 19.94],
  ['pl', 51.11, 17.04],
  ['pl', 52.41, 16.93],
  ['pl', 54.35, 18.65],
  ['pl', 51.76, 19.46],
  ['pl', 53.43, 14.55],
  ['pl', 51.25, 22.57],
  ['pt', 38.72, -9.14],
  ['pt', 41.15, -8.61],
  ['pt', 37.02, -7.93],
  ['ro', 44.43, 26.1],
  ['ro', 46.77, 23.6],
  ['ro', 47.16, 27.59],
  ['ro', 45.75, 21.23],
  ['ro', 44.18, 28.63],
  ['se', 59.33, 18.07],
  ['se', 57.71, 11.97],
  ['se', 55.6, 13.0],
  ['se', 63.83, 20.26],
  ['si', 46.06, 14.51],
  ['si', 46.55, 15.65],
  ['sk', 48.15, 17.11],
  ['sk', 48.72, 21.26],
  ['ch', 46.95, 7.45],
  ['ch', 47.38, 8.54],
  ['ch', 46.2, 6.14],
  ['no', 59.91, 10.75],
  ['no', 60.39, 5.32],
  ['no', 63.43, 10.39],
  ['is', 64.15, -21.94],
  ['rs', 44.79, 20.45],
  ['ba', 43.86, 18.41],
  ['me', 42.44, 19.26],
  ['mk', 41.99, 21.43],
  ['al', 41.33, 19.82],
  ['xk', 42.66, 21.17],
  ['md', 47.01, 28.86],
  ['ua', 50.45, 30.52],
  ['ua', 49.84, 24.03],
  ['ua', 46.48, 30.72],
  ['ua', 49.99, 36.23],
  ['by', 53.9, 27.56],
  ['tr', 41.01, 28.98],
  ['tr', 39.93, 32.86],
  ['tr', 38.42, 27.14],
  ['us', 40.71, -74.01],
  ['us', 34.05, -118.24],
  ['us', 41.88, -87.63],
  ['us', 29.76, -95.37],
  ['us', 38.91, -77.04],
  ['us', 47.61, -122.33],
  ['us', 39.74, -104.99],
  ['us', 25.76, -80.19],
  ['ca', 43.65, -79.38],
  ['ca', 45.5, -73.57],
  ['ca', 49.28, -123.12],
  ['ca', 51.05, -114.07],
  ['mx', 19.43, -99.13],
  ['br', -23.55, -46.63],
  ['br', -15.79, -47.88],
  ['ar', -34.6, -58.38],
  ['au', -33.87, 151.21],
  ['au', -37.81, 144.96],
  ['au', -31.95, 115.86],
  ['nz', -36.85, 174.76],
  ['jp', 35.68, 139.69],
  ['in', 28.61, 77.21],
  ['in', 19.08, 72.88],
  ['cn', 39.9, 116.4],
  ['cn', 31.23, 121.47],
  ['za', -26.2, 28.05],
  ['za', -33.92, 18.42],
  ['ng', 6.52, 3.38],
  ['eg', 30.04, 31.24],
  ['ke', -1.29, 36.82],
  ['ma', 33.57, -7.59],
]

/** Further than this from every city, we say we don't know. */
const MAX_KM = 400

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}

/** The country of the nearest known city, or nothing if none is close. */
export function nearestCountry(lat: number, lon: number): string | undefined {
  let best: string | undefined
  let bestKm = MAX_KM
  for (const [country, cLat, cLon] of CITIES) {
    const km = distanceKm(lat, lon, cLat, cLon)
    if (km < bestKm) {
      bestKm = km
      best = country
    }
  }
  return best && isCountry(best) ? best : undefined
}

export type LocateResult =
  {status: 'found'; country: string} | {status: 'denied'} | {status: 'unknown'}

/**
 * Ask for the device's position, then work out its country. The permission
 * prompt comes from the browser or OS, and only appears because the reader
 * pressed a button that calls this.
 */
export async function locateCountry(): Promise<LocateResult> {
  if (IS_WEB) return locateOnWeb()
  try {
    const permission = await Location.requestForegroundPermissionsAsync()
    if (!permission.granted) return {status: 'denied'}
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Lowest,
    })
    const {latitude, longitude} = position.coords
    const places = await Location.reverseGeocodeAsync({latitude, longitude})
    const code = places.at(0)?.isoCountryCode?.toLowerCase()
    const country =
      code && isCountry(code) ? code : nearestCountry(latitude, longitude)
    return country ? {status: 'found', country} : {status: 'unknown'}
  } catch {
    return {status: 'unknown'}
  }
}

/**
 * Whether the reader has already let the app use their location, without
 * asking: true only when the browser or OS says it was granted before.
 */
export async function locationAlreadyGranted(): Promise<boolean> {
  try {
    if (!IS_WEB) {
      return (await Location.getForegroundPermissionsAsync()).granted
    }
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      return false
    }
    const status = await navigator.permissions.query({name: 'geolocation'})
    return status.state === 'granted'
  } catch {
    return false
  }
}

/**
 * Whether the reader has refused the app their location, so the app stops
 * offering to use it.
 */
export async function locationRefused(): Promise<boolean> {
  try {
    if (!IS_WEB) {
      const permission = await Location.getForegroundPermissionsAsync()
      return !permission.granted && !permission.canAskAgain
    }
    if (typeof navigator === 'undefined' || !navigator.permissions) {
      return false
    }
    const status = await navigator.permissions.query({name: 'geolocation'})
    return status.state === 'denied'
  } catch {
    return false
  }
}

function locateOnWeb(): Promise<LocateResult> {
  return new Promise(resolve => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({status: 'unknown'})
      return
    }
    navigator.geolocation.getCurrentPosition(
      position => {
        const country = nearestCountry(
          position.coords.latitude,
          position.coords.longitude,
        )
        resolve(country ? {status: 'found', country} : {status: 'unknown'})
      },
      error => {
        resolve(
          error.code === error.PERMISSION_DENIED
            ? {status: 'denied'}
            : {status: 'unknown'},
        )
      },
      {enableHighAccuracy: false, timeout: 15000, maximumAge: 600000},
    )
  })
}
