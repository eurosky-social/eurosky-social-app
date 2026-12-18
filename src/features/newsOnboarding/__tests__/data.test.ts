import {AppLanguage} from '#/locale/languages'
import {findPublisherByDid} from '#/features/publishers/registry'
import {ACCOUNTS} from '../data/accounts'
import {ISO_LANGUAGES, QUICK_LANGUAGES} from '../data/languages'
import {PLACES, TIME_ZONE_PLACES} from '../data/places'
import {ADJACENT_TOPICS, TOPICS} from '../data/topics'

describe('topics', () => {
  it('has the 17 IPTC level-1 topics, unique, ordered by popularity', () => {
    expect(TOPICS).toHaveLength(17)
    expect(new Set(TOPICS.map(t => t.code)).size).toBe(17)
    expect(TOPICS[0]).toMatchObject({
      code: 'medtop:11000000',
      shortLabel: {en: 'Politics', de: 'Politik'},
      officialLabel: {en: 'politics and government', de: 'Politik'},
    })
    expect(TOPICS.map(t => t.popularity)).toEqual(
      [...Array(17)].map((_, i) => i + 1),
    )
  })

  it('only points adjacency at known topics', () => {
    const codes = new Set(TOPICS.map(t => t.code))
    for (const [from, to] of Object.entries(ADJACENT_TOPICS)) {
      expect(codes).toContain(from)
      for (const code of to ?? []) expect(codes).toContain(code)
    }
  })
})

describe('languages', () => {
  it('offers the 12 quick languages in order, each a supported AppLanguage', () => {
    expect(QUICK_LANGUAGES.map(l => l.code)).toEqual([
      'en',
      'de',
      'fr',
      'es',
      'it',
      'pl',
      'nl',
      'pt-PT',
      'ro',
      'uk',
      'sv',
      'el',
    ])
    for (const l of QUICK_LANGUAGES) {
      expect(Object.values(AppLanguage)).toContain(l.code)
    }
  })

  it('covers the ISO 639-1 languages for search', () => {
    expect(ISO_LANGUAGES.length).toBeGreaterThan(150)
    expect(ISO_LANGUAGES.find(l => l.code === 'gl')?.nativeName).toBe('galego')
  })
})

describe('places', () => {
  it('gives every country, region and city an existing parent', () => {
    const ids = new Set(PLACES.map(p => p.id))
    for (const p of PLACES) {
      if (p.kind === 'global' || p.kind === 'worldRegion') continue
      expect(ids).toContain(p.parentId)
    }
  })

  it('uses GeoNames ids and coordinates for cities', () => {
    const cities = PLACES.filter(p => p.kind === 'city')
    expect(cities.length).toBeGreaterThanOrEqual(50)
    for (const city of cities) {
      expect(city.id).toMatch(/^geonames:\d+$/)
      expect(typeof city.lat).toBe('number')
      expect(typeof city.lon).toBe('number')
    }
  })

  it('maps time zones only to known places', () => {
    const ids = new Set(PLACES.map(p => p.id))
    for (const places of Object.values(TIME_ZONE_PLACES)) {
      for (const id of places) expect(ids).toContain(id)
    }
  })
})

describe('accounts', () => {
  it('keeps fake DIDs out of the publisher registry', () => {
    for (const a of ACCOUNTS) {
      expect(a.did).toMatch(/^did:plc:fake/)
      expect(findPublisherByDid(a.did)).toBeUndefined()
    }
  })

  it('covers every topic and has all four creator kinds', () => {
    for (const t of TOPICS) {
      expect(ACCOUNTS.some(a => a.topics.includes(t.code))).toBe(true)
    }
    for (const kind of ['journalist', 'commentator', 'explainer', 'expert']) {
      expect(ACCOUNTS.some(a => a.kind === kind)).toBe(true)
    }
  })

  it('gives every account a headline in one of its languages', () => {
    for (const a of ACCOUNTS) {
      expect(a.languages.some(code => !!a.latestHeadline[code])).toBe(true)
    }
  })
})
