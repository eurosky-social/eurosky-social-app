import {AppLanguage} from '#/locale/languages'
import {parentMix, placeById, placeFlag, searchPlaces} from '../logic/places'
import {
  effectiveNewsLanguages,
  effectivePlaces,
  effectiveTopics,
  labelLanguage,
  needsConfirmation,
} from '../logic/selection'
import {type Selection} from '../types'

const empty: Selection = {
  appLanguage: AppLanguage.de,
  newsLanguages: [],
  topics: [],
  places: [],
  follows: [],
}

it('falls back to the app language, popular topics, and Global + Europe', () => {
  const s: Selection = {...empty, topics: ['medtop:15000000']}
  expect(effectiveNewsLanguages(s)).toEqual(['de'])
  expect(effectiveTopics(s)).toEqual([
    'medtop:15000000',
    'medtop:11000000',
    'medtop:04000000',
  ])
  expect(effectivePlaces(s)).toEqual(['global', 'm49:150'])
})

it('uses the base code of a regional app language', () => {
  expect(
    effectiveNewsLanguages({...empty, appLanguage: AppLanguage.pt_PT}),
  ).toEqual(['pt-PT'])
  expect(
    effectiveNewsLanguages({...empty, appLanguage: AppLanguage.en_GB}),
  ).toEqual(['en'])
})

it('keeps three or more picked topics as they are', () => {
  const topics = [
    'medtop:17000000',
    'medtop:12000000',
    'medtop:09000000',
  ] as const
  expect(effectiveTopics({...empty, topics: [...topics]})).toEqual([...topics])
})

it('asks for confirmation below 3', () => {
  expect([0, 2, 3, 5].map(needsConfirmation)).toEqual([
    true,
    true,
    false,
    false,
  ])
})

it('adds a light parent mix for a city, region-first', () => {
  expect(parentMix('geonames:2867714').map(p => p.id)).toEqual([
    'iso:DE-BY',
    'iso:DE',
  ])
  expect(parentMix('iso:DE-BY').map(p => p.id)).toEqual(['iso:DE'])
  expect(parentMix('iso:DE')).toEqual([])
})

it('finds places by any of their names, ignoring case and accents', () => {
  expect(searchPlaces('mün', AppLanguage.de)[0]?.id).toBe('geonames:2867714')
  expect(searchPlaces('munich', AppLanguage.en)[0]?.id).toBe('geonames:2867714')
  expect(searchPlaces('zurich', AppLanguage.en).map(p => p.id)).toContain(
    'geonames:2657896',
  )
  expect(searchPlaces('', AppLanguage.en)).toEqual([])
  expect(placeById('iso:DE')?.name.de).toBe('Deutschland')
})

it('labels data in German only for the German app language', () => {
  expect(labelLanguage(AppLanguage.de)).toBe('de')
  expect(labelLanguage(AppLanguage.en_GB)).toBe('en')
  expect(labelLanguage(AppLanguage.fr)).toBe('en')
})

it('gives places a flag: their own, their country’s, or a globe', () => {
  const flag = (id: string) => placeFlag(placeById(id)!)
  expect(flag('iso:DE')).toBe('🇩🇪')
  expect(flag('iso:GB')).toBe('🇬🇧')
  expect(flag('iso:DE-BY')).toBe('🇩🇪')
  expect(flag('geonames:2867714')).toBe('🇩🇪')
  expect(flag('m49:150')).toBe('🇪🇺')
  expect(flag('global')).toBe('🌐')
  expect(flag('m49:019')).toBe('🌎')
  expect(flag('m49:142')).toBe('🌏')
  expect(flag('m49:002')).toBe('🌍')
})
