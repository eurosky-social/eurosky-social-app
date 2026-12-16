import {languageToOffer} from './LanguageOffer'

jest.mock('#/components/Prompt', () => ({}))
jest.mock('#/features/newsPreferences', () => ({}))
jest.mock('#/features/newsPreferences/languages', () => ({}))

describe('languageToOffer', () => {
  it('offers a language the reader doesn’t read news in', () => {
    expect(languageToOffer('fr', ['en', 'nl'])).toBe('fr')
  })

  it('offers nothing for one of the reader’s languages, regional or not', () => {
    expect(languageToOffer('en', ['en'])).toBeUndefined()
    expect(languageToOffer('pt-BR', ['pt'])).toBeUndefined()
  })

  it('offers nothing when the publication’s language is unknown', () => {
    expect(languageToOffer(undefined, ['en'])).toBeUndefined()
  })
})
