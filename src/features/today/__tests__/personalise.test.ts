import {
  countryCode,
  knownOutlets,
  knownTopics,
  newsLanguages,
} from '../personalise'

describe('personalise', () => {
  it('keeps only two-letter country codes, in lower case', () => {
    expect(countryCode('GB')).toBe('gb')
    expect(countryCode('eu')).toBe('eu')
    expect(countryCode('c:europe')).toBeUndefined()
    expect(countryCode(undefined)).toBeUndefined()
  })

  it('sends languages without their region, once each', () => {
    expect(newsLanguages(['en-GB', 'en', 'de_AT', 'NL', '??'])).toEqual([
      'en',
      'de',
      'nl',
    ])
  })

  it('drops topics the service has no theme for', () => {
    expect(
      knownTopics(['science', 'medtop:01000000'], ['science', 'sport']),
    ).toEqual(['science'])
  })

  it('boosts only outlets the service reads, and none before they load', () => {
    expect(
      knownOutlets(['did:b', 'did:a', 'did:x'], ['did:a', 'did:b', null]),
    ).toEqual(['did:a', 'did:b'])
    expect(knownOutlets(['did:a'], undefined)).toEqual([])
  })
})
