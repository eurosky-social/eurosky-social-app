import {countryFlag, publicationFacts} from './publication'

const full = {
  key: 'p',
  href: '/publisher/p',
  name: 'Publisher',
  country: 'nl',
  language: 'nl',
  followers: 1200,
}

it('shows fewer facts at smaller sizes', () => {
  expect(publicationFacts('large', full)).toEqual([
    'country',
    'language',
    'followers',
  ])
  expect(publicationFacts('medium', full)).toEqual(['country', 'followers'])
  expect(publicationFacts('small', full)).toEqual([])
})

it('leaves out facts it does not know', () => {
  expect(publicationFacts('large', {...full, country: undefined})).toEqual([
    'language',
    'followers',
  ])
  expect(publicationFacts('medium', {})).toEqual([])
})

it('spells a country as its flag', () => {
  expect(countryFlag('nl')).toBe('🇳🇱')
  expect(countryFlag('GB')).toBe('🇬🇧')
})
