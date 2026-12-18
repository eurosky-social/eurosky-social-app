import {AppLanguage} from '#/locale/languages'
import {mapLegacyPicks} from '../logic/selection'
import {
  defaultAppLanguage,
  locationSuggestions,
  nearestCity,
  suggestNewsLanguages,
  suggestPlaces,
} from '../logic/suggest'
import {type DeviceSignals} from '../types'

const austrian: DeviceSignals = {
  languageTags: ['de-AT', 'en-GB'],
  regionCodes: ['AT'],
  timeZone: 'Europe/Vienna',
}

describe('defaultAppLanguage', () => {
  it('picks German only when the first device language is German', () => {
    expect(defaultAppLanguage(austrian)).toBe(AppLanguage.de)
    expect(
      defaultAppLanguage({...austrian, languageTags: ['fr-FR', 'de-DE']}),
    ).toBe(AppLanguage.en)
    expect(defaultAppLanguage({...austrian, languageTags: []})).toBe(
      AppLanguage.en,
    )
  })
})

describe('suggestNewsLanguages', () => {
  it('suggests device languages in device order, deduped to known codes', () => {
    expect(suggestNewsLanguages(austrian)).toEqual(['de', 'en'])
    expect(
      suggestNewsLanguages({...austrian, languageTags: ['pt-PT', 'xx-YY']}),
    ).toEqual(['pt-PT'])
    expect(
      suggestNewsLanguages({...austrian, languageTags: ['de-DE', 'de-CH']}),
    ).toEqual(['de'])
  })
})

describe('suggestPlaces', () => {
  it('suggests the country, then the city, then Europe', () => {
    expect(suggestPlaces(austrian)).toEqual([
      'iso:AT',
      'geonames:2761369',
      'm49:150',
    ])
  })

  it('keeps every device country, in order', () => {
    expect(
      suggestPlaces({
        languageTags: ['de-DE'],
        regionCodes: ['DE', 'CH'],
        timeZone: 'Europe/Zurich',
      }),
    ).toEqual(['iso:DE', 'iso:CH', 'geonames:2657896', 'm49:150'])
  })

  it('degrades to Europe and Global with no useful signals', () => {
    expect(
      suggestPlaces({languageTags: [], regionCodes: [], timeZone: 'UTC'}),
    ).toEqual(['m49:150', 'global'])
    expect(
      suggestPlaces({languageTags: ['ja-JP'], regionCodes: ['JP']}),
    ).toEqual(['m49:150', 'global'])
  })
})

describe('nearestCity', () => {
  it('finds the nearest major city', () => {
    expect(nearestCity(48.14, 11.58)?.id).toBe('geonames:2867714')
    expect(nearestCity(52.37, 4.9)?.id).toBe('geonames:2759794')
  })

  it('finds nothing far from every city', () => {
    expect(nearestCity(0, 0)).toBeUndefined()
  })
})

describe('mapLegacyPicks', () => {
  it('maps old news topics to IPTC codes, dropping general and duplicates', () => {
    expect(
      mapLegacyPicks({
        topics: ['politics', 'tech', 'science', 'general', 'climate'],
        regions: ['germany', 'europe'],
      }),
    ).toEqual({
      topics: ['medtop:11000000', 'medtop:13000000', 'medtop:06000000'],
      places: ['iso:DE', 'm49:150'],
    })
  })

  it('maps short region ids and Dutch provinces', () => {
    expect(
      mapLegacyPicks({
        topics: ['sports', 'art-culture'],
        regions: ['uk', 'dk', 'nl-noord-holland', 'global', 'nowhere'],
      }),
    ).toEqual({
      topics: ['medtop:15000000', 'medtop:01000000'],
      places: ['iso:GB', 'iso:DK', 'iso:NL-NH', 'global'],
    })
  })
})

describe('locationSuggestions', () => {
  it('suggests the nearest city and its region', () => {
    expect(locationSuggestions(48.14, 11.58)).toEqual([
      'geonames:2867714',
      'iso:DE-BY',
    ])
  })

  it('suggests a capital without a region on its own', () => {
    expect(locationSuggestions(38.72, -9.14)).toEqual(['geonames:2267057'])
  })

  it('suggests nothing far from every city', () => {
    expect(locationSuggestions(0, 0)).toEqual([])
  })
})
