/**
 * Naming a position from the town list shipped with the app
 * (`townsData.ts`, from GeoNames), so nothing about where the reader is
 * leaves their device. The list is about 280 KB, so it loads only when
 * something needs it: sharing a location, or showing it.
 */

/** A town this close is the one we name: "Near Potsdam". */
export const NEAR_KM = 30
/** Further than this from every town, we don't guess the country. */
export const COUNTRY_KM = 150

export type Town = {
  name: string
  /** The region's name, such as Brandenburg. Empty when the list has none. */
  region: string
  /** Lower-case ISO 3166-1 alpha-2. */
  country: string
  lat: number
  lon: number
}

/** The town list, parsed into columns so finding the nearest is quick. */
export type TownIndex = {
  names: string[]
  regions: {country: string; name: string}[]
  regionOf: Int32Array
  lat: Float64Array
  lon: Float64Array
}

/** What the town list says about a position. */
export type NamedPlace = {
  /** The nearest town, when one is within NEAR_KM. */
  town?: Town
  /** The country, when a town is within COUNTRY_KM. */
  country?: string
}

/** Great-circle distance in km. */
export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Reads the generated text columns: see scripts/gen-news-towns.mjs. */
export function parseTowns(regionsText: string, townsText: string): TownIndex {
  const regions = regionsText.split('\n').map(line => {
    const [country, name = ''] = line.split('|')
    return {country, name}
  })
  const lines = townsText.split('\n')
  const index: TownIndex = {
    names: new Array<string>(lines.length),
    regions,
    regionOf: new Int32Array(lines.length),
    lat: new Float64Array(lines.length),
    lon: new Float64Array(lines.length),
  }
  lines.forEach((line, i) => {
    const [name, region, lat, lon] = line.split('|')
    index.names[i] = name
    index.regionOf[i] = Number(region)
    index.lat[i] = Number(lat) / 100
    index.lon[i] = Number(lon) / 100
  })
  return index
}

/** The nearest town to a position, and its country when near enough. */
export function namePlace(
  towns: TownIndex,
  lat: number,
  lon: number,
): NamedPlace {
  let best = -1
  let bestKm = Infinity
  for (let i = 0; i < towns.names.length; i++) {
    const km = distanceKm(lat, lon, towns.lat[i], towns.lon[i])
    if (km < bestKm) {
      bestKm = km
      best = i
    }
  }
  if (best < 0 || bestKm > COUNTRY_KM) return {}
  const region = towns.regions[towns.regionOf[best]]
  const town: Town = {
    name: towns.names[best],
    region: region?.name ?? '',
    country: region?.country ?? '',
    lat: towns.lat[best],
    lon: towns.lon[best],
  }
  return {
    town: bestKm <= NEAR_KM ? town : undefined,
    country: town.country || undefined,
  }
}

let loading: Promise<TownIndex> | undefined

/** The town list, loaded and parsed once, the first time it is needed. */
export function loadTowns(): Promise<TownIndex> {
  loading ??= import('./townsData')
    .then(data => parseTowns(data.REGIONS, data.TOWNS))
    .catch(error => {
      /* Let a later call try again rather than keep the failure. */
      loading = undefined
      throw error
    })
  return loading
}
