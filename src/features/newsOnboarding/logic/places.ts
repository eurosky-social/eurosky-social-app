import {type AppLanguage} from '#/locale/languages'
import {PLACES} from '../data/places'
import {type Place, type PlaceId, type PlaceKind} from '../types'

const BY_ID = new Map(PLACES.map(place => [place.id, place]))

const KIND_ORDER: Record<PlaceKind, number> = {
  global: 0,
  worldRegion: 1,
  country: 2,
  region: 3,
  city: 4,
}

/** Look up a place by id. */
export function placeById(id: PlaceId) {
  return BY_ID.get(id)
}

/** A place's name in the app language (German for `de`, else English). */
export function placeName(place: Place, appLanguage: AppLanguage | string) {
  return appLanguage === 'de' ? place.name.de : place.name.en
}

/**
 * The places whose top stories a city or region brings along: its region,
 * then its country. World regions are not part of the mix.
 */
export function parentMix(id: PlaceId): Place[] {
  const parents: Place[] = []
  let current = BY_ID.get(id)
  if (!current || (current.kind !== 'city' && current.kind !== 'region')) {
    return parents
  }
  while (current?.parentId) {
    const parent = BY_ID.get(current.parentId)
    if (!parent || (parent.kind !== 'region' && parent.kind !== 'country')) {
      break
    }
    parents.push(parent)
    current = parent
  }
  return parents
}

/** Whether a place is the given ancestor or lies inside it. */
export function isWithin(id: PlaceId, ancestorId: PlaceId) {
  let current = BY_ID.get(id)
  while (current) {
    if (current.id === ancestorId) return true
    current = current.parentId ? BY_ID.get(current.parentId) : undefined
  }
  return false
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function words(text: string) {
  return normalize(text)
    .split(/[\s\-/,.()]+/)
    .filter(Boolean)
}

/**
 * Places whose English, German or native name starts with the query, or has a
 * word that does. Ignores case and accents. Broad places come first.
 */
export function searchPlaces(query: string, appLanguage: AppLanguage) {
  const q = normalize(query.trim())
  if (!q) return []
  const matches = PLACES.filter(place => {
    const names = [place.name.en, place.name.de, place.name.native ?? '']
    return names.some(
      name =>
        normalize(name).startsWith(q) || words(name).some(w => w.startsWith(q)),
    )
  })
  return matches
    .sort((x, y) => {
      const xName = normalize(placeName(x, appLanguage)).startsWith(q) ? 0 : 1
      const yName = normalize(placeName(y, appLanguage)).startsWith(q) ? 0 : 1
      return xName - yName || KIND_ORDER[x.kind] - KIND_ORDER[y.kind]
    })
    .slice(0, 12)
}

/** Globes and the EU flag for areas that have no country flag of their own. */
const AREA_FLAGS: Record<string, string> = {
  global: '🌐',
  'm49:150': '🇪🇺',
  'm49:002': '🌍',
  'm49:145': '🌍',
  'm49:019': '🌎',
  'm49:142': '🌏',
  'm49:009': '🌏',
}

/** A country code as its flag emoji, from regional indicator letters. */
function countryFlag(code: string) {
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map(char => 0x1f1e6 + char.charCodeAt(0) - 65),
  )
}

/**
 * A place's flag: its own for a country, its country's for a region or city,
 * and a globe (or the EU flag for Europe) for wider areas.
 */
export function placeFlag(place: Place): string {
  if (AREA_FLAGS[place.id]) return AREA_FLAGS[place.id]
  let current: Place | undefined = place
  while (current && current.kind !== 'country') {
    current = current.parentId ? BY_ID.get(current.parentId) : undefined
  }
  return current ? countryFlag(current.id.replace('iso:', '')) : '🌐'
}
