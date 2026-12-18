import {AppLanguage} from '#/locale/languages'
import {ISO_LANGUAGES, QUICK_LANGUAGES} from '../data/languages'
import {PLACES, TIME_ZONE_PLACES} from '../data/places'
import {
  type DeviceSignals,
  type LangCode,
  type Place,
  type PlaceId,
} from '../types'

/** Beyond this distance there is no “nearest” major city. */
const NEAREST_CITY_KM = 150

/** German when the device's first language is German, otherwise English. */
export function defaultAppLanguage(d: DeviceSignals): AppLanguage {
  const first = d.languageTags[0]?.split('-')[0]
  return first === 'de' ? AppLanguage.de : AppLanguage.en
}

function knownCode(tag: string): LangCode | undefined {
  const all = [...QUICK_LANGUAGES, ...ISO_LANGUAGES]
  if (all.some(l => l.code === tag)) return tag
  const base = tag.split('-')[0]
  return all.some(l => l.code === base) ? base : undefined
}

/** The device's languages as news languages, in device order, deduplicated. */
export function suggestNewsLanguages(d: DeviceSignals): LangCode[] {
  const codes: LangCode[] = []
  for (const tag of d.languageTags) {
    const code = knownCode(tag)
    if (code && !codes.includes(code)) codes.push(code)
  }
  return codes
}

/**
 * Places suggested from the device: its countries, then what its time zone
 * points at (country and city), then Europe. With nothing to go on, Europe and
 * Global.
 */
export function suggestPlaces(d: DeviceSignals): PlaceId[] {
  const ids = new Set(PLACES.map(p => p.id))
  const suggested: PlaceId[] = []
  const add = (id: PlaceId) => {
    if (ids.has(id) && !suggested.includes(id)) suggested.push(id)
  }
  for (const region of d.regionCodes) add(`iso:${region.toUpperCase()}`)
  for (const id of (d.timeZone && TIME_ZONE_PLACES[d.timeZone]) || []) add(id)
  if (!suggested.length) return ['m49:150', 'global']
  add('m49:150')
  return suggested
}

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** The nearest major city within 150 km, if any. */
export function nearestCity(lat: number, lon: number): Place | undefined {
  let best: Place | undefined
  let bestKm = NEAREST_CITY_KM
  for (const place of PLACES) {
    if (place.kind !== 'city' || place.lat === undefined) continue
    const km = distanceKm(lat, lon, place.lat, place.lon ?? 0)
    if (km <= bestKm) {
      best = place
      bestKm = km
    }
  }
  return best
}

/**
 * What a position suggests: the nearest major city and, when it has one, its
 * region.
 */
export function locationSuggestions(lat: number, lon: number): PlaceId[] {
  const city = nearestCity(lat, lon)
  if (!city) return []
  const parent = PLACES.find(place => place.id === city.parentId)
  return parent?.kind === 'region' ? [city.id, parent.id] : [city.id]
}
