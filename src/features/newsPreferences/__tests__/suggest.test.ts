import {type Publisher} from '#/features/publishers/registry'
import {suggestPublishers} from '../suggest'

const pub = (
  id: string,
  country: string,
  language: string,
  kind: string,
  themes?: Record<string, number>,
): Publisher => ({
  id,
  name: id,
  domain: `${id}.example`,
  did: `did:plc:${id}`,
  country,
  language,
  kind,
  themes,
})

const PUBLISHERS = [
  pub('rtvutrecht', 'nl', 'nl', 'regional broadcaster'),
  pub('ftm', 'nl', 'nl', 'investigative'),
  pub('nrc', 'nl', 'nl', 'national daily'),
  pub('guardian', 'gb', 'en', 'national daily'),
  pub('euractiv', 'eu', 'en', 'european specialist'),
  pub('euobserver', 'eu', 'en', 'european'),
  pub('zeit', 'de', 'de', 'national weekly'),
  pub('taz', 'de', 'de', 'national daily', {climate: 9, politics: 1}),
]
const none = new Map<string, number>()

describe('suggestPublishers', () => {
  it('only suggests titles in the reader’s languages', () => {
    const {local, wide} = suggestPublishers({
      publishers: PUBLISHERS,
      followers: none,
      places: ['nl', 'eu'],
      languages: ['en'],
      topics: [],
    })
    expect([...local, ...wide].every(p => p.language === 'en')).toBe(true)
  })

  it('puts local and niche titles from the reader’s places in the first row', () => {
    const {local, wide} = suggestPublishers({
      publishers: PUBLISHERS,
      followers: none,
      places: ['nl', 'eu'],
      languages: ['en', 'nl'],
      topics: [],
    })
    expect(local.map(p => p.id)).toEqual(['rtvutrecht', 'ftm'])
    expect(wide.map(p => p.id)).toContain('nrc')
    expect(wide.map(p => p.id)).toContain('euobserver')
    expect(wide[0].id).toBe('nrc')
  })

  it('ranks by the reader’s topics', () => {
    const {wide} = suggestPublishers({
      publishers: PUBLISHERS,
      followers: none,
      places: ['nl', 'de'],
      languages: ['de'],
      topics: ['climate'],
    })
    expect(wide[0].id).toBe('taz')
  })

  it('caps each row', () => {
    const many = Array.from({length: 30}, (_, i) =>
      pub(`p${i}`, 'nl', 'nl', 'national daily'),
    )
    const {wide} = suggestPublishers({
      publishers: many,
      followers: none,
      places: ['nl'],
      languages: ['nl'],
      topics: [],
    })
    expect(wide).toHaveLength(10)
  })
})
