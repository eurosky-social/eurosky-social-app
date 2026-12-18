import {
  EU,
  GLOBAL,
  isCountry,
  placeKind,
  searchPlaces,
  suggestLanguages,
  suggestPlaces,
} from '../places'
import {choseNothing, placeSections, progressOf} from '../today'

const NAMES: Record<string, string> = {
  g: 'Global news',
  eu: 'European Union',
  'c:europe': 'Europe',
  de: 'Germany',
  nl: 'Netherlands',
  be: 'Belgium',
  ee: 'Estonia',
  es: 'Spain',
}
const nameOf = (id: string) => NAMES[id] ?? id

describe('placeKind', () => {
  it('tells places apart', () => {
    expect(placeKind(GLOBAL)).toBe('global')
    expect(placeKind(EU)).toBe('union')
    expect(placeKind('c:asia')).toBe('continent')
    expect(placeKind('nl')).toBe('country')
    expect(isCountry('nl')).toBe(true)
    expect(isCountry('xx')).toBe(false)
  })
})

describe('suggestPlaces', () => {
  it('suggests where the reader is first, then its neighbours, never a chosen place', () => {
    const out = suggestPlaces({here: 'nl', places: ['eu', 'be']})
    expect(out[0]).toBe('nl')
    expect(out[1]).toBe('de')
    expect(out).not.toContain('be')
    expect(out).not.toContain('eu')
    expect(out.length).toBeLessThanOrEqual(6)
  })

  it('does not suggest where the reader is once they follow it', () => {
    const out = suggestPlaces({here: 'nl', places: ['nl']})
    expect(out).not.toContain('nl')
    expect(out[0]).toBe('eu')
  })

  it('offers global news until it is chosen', () => {
    expect(suggestPlaces({here: 'nl', places: ['eu']})).toContain(GLOBAL)
    expect(suggestPlaces({here: 'nl', places: ['eu', GLOBAL]})).not.toContain(
      GLOBAL,
    )
  })

  it('follows the country the reader is in with the EU and its neighbours', () => {
    expect(suggestPlaces({places: [], here: 'fr'}).slice(0, 3)).toEqual([
      'fr',
      'eu',
      'be',
    ])
  })

  it('offers the EU first until the reader adds it', () => {
    expect(suggestPlaces({places: []})[0]).toBe('eu')
    expect(suggestPlaces({places: ['eu']})).not.toContain('eu')
  })
})

describe('suggestLanguages', () => {
  it('offers the reader’s own languages first, with no place', () => {
    expect(
      suggestLanguages({
        places: ['de'],
        languages: ['fr'],
        own: ['fr-FR', 'en-GB', 'en'],
      }),
    ).toEqual([{language: 'en'}, {language: 'de', from: 'de'}])
  })

  it('suggests the languages of the places, once, leaving out chosen', () => {
    expect(
      suggestLanguages({places: ['be', 'nl', 'de'], languages: ['en']}),
    ).toEqual([
      {language: 'nl', from: 'be'},
      {language: 'fr', from: 'be'},
      {language: 'de', from: 'be'},
    ])
    expect(suggestLanguages({places: ['nl'], languages: ['en', 'nl']})).toEqual(
      [],
    )
  })
})

describe('searchPlaces', () => {
  it('finds by the start of a name, ignoring accents and case', () => {
    expect(searchPlaces('GERM', {nameOf})).toEqual(['de'])
  })

  it('finds by a word in the name', () => {
    expect(searchPlaces('union', {nameOf})).toEqual(['eu'])
  })

  it('finds by the local name', () => {
    expect(
      searchPlaces('deutsch', {
        nameOf,
        localNameOf: id => (id === 'de' ? 'Deutschland' : undefined),
      }),
    ).toEqual(['de'])
  })

  it('leaves out continents and unions when asked for countries', () => {
    expect(searchPlaces('eu', {nameOf, countriesOnly: true})).not.toContain(
      'eu',
    )
  })

  it('returns nothing for an empty query', () => {
    expect(searchPlaces('  ', {nameOf})).toEqual([])
  })
})

describe('placeSections', () => {
  it('gives countries and the EU sections, once each, in the reader’s order', () => {
    expect(
      placeSections({
        places: ['nl', 'eu', 'g', 'c:asia', 'de', 'nl'],
        languages: [],
        topics: [],
      }),
    ).toEqual(['nl', 'eu', 'de'])
  })

  it('measures progress from the answers', () => {
    expect(progressOf({})).toBe(6)
    expect(progressOf({places: true, topics: true})).toBe(55)
    expect(choseNothing({})).toBe(true)
    expect(choseNothing({topics: true})).toBe(false)
  })
})
