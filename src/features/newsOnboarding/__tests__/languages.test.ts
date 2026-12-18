import {
  displayName,
  GREETINGS,
  QUICK_LANGUAGES,
  searchLanguages,
} from '../data/languages'

it('finds languages by native or English name, ignoring case and accents', () => {
  expect(searchLanguages('gal').map(l => l.code)).toContain('gl')
  expect(searchLanguages('germ').map(l => l.code)).toContain('de')
  expect(searchLanguages('portug').map(l => l.code)).toContain('pt')
  expect(searchLanguages('ελλ').map(l => l.code)).toContain('el')
})

it('returns nothing for an empty query and at most 12 results', () => {
  expect(searchLanguages('  ')).toEqual([])
  expect(searchLanguages('a').length).toBeLessThanOrEqual(12)
})

it('capitalises native names for display', () => {
  expect(
    displayName({code: 'gl', nativeName: 'galego', englishName: 'Galician'}),
  ).toBe('Galego')
})

it('has a distinct greeting for every quick-pick language', () => {
  const greetings = QUICK_LANGUAGES.map(l => GREETINGS[l.code])
  expect(greetings.every(Boolean)).toBe(true)
  expect(new Set(greetings).size).toBe(greetings.length)
})
