import {describe, expect, it} from '@jest/globals'

import {COUNTRY_KM, distanceKm, namePlace, NEAR_KM, parseTowns} from '../towns'
import {REGIONS, TOWNS} from '../townsData'

const towns = parseTowns(REGIONS, TOWNS)

describe('namePlace', () => {
  it('names the nearest town, its region and country', () => {
    expect(namePlace(towns, 52.4, 13.06)).toMatchObject({
      town: {name: 'Potsdam', region: 'Brandenburg', country: 'de'},
      country: 'de',
    })
  })

  it('finds the right country close to a border', () => {
    /* Kerkrade (NL) and Herzogenrath (DE) touch. */
    expect(namePlace(towns, 50.866, 6.07).country).toBe('nl')
    expect(namePlace(towns, 50.87, 6.1).country).toBe('de')
  })

  it('gives the country but no town when the nearest is far', () => {
    /* At sea, about 55 km off Portugal's coast. */
    const place = namePlace(towns, 39.5, -10.0)
    expect(place.town).toBeUndefined()
    expect(place.country).toBe('pt')
  })

  it('knows nothing in the middle of the ocean', () => {
    expect(namePlace(towns, 40, -40)).toEqual({})
  })

  it('keeps the cut-offs in order', () => {
    expect(NEAR_KM).toBeLessThan(COUNTRY_KM)
    expect(Math.round(distanceKm(52.52, 13.4, 48.14, 11.58))).toBe(504)
  })
})
