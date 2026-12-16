import {
  acrossCountries,
  byFollowers,
  byName,
  matchesSearch,
  MAX_SECTION_SIZE,
  publicationKind,
  publicationReach,
  publicationSections,
  rotate,
  themeShare,
} from './publications'
import {type Publisher} from './registry'

function publisher(id: string, extra: Partial<Publisher> = {}): Publisher {
  return {id, name: id, domain: `${id}.test`, did: `did:plc:${id}`, ...extra}
}

const ids = (list: readonly Publisher[]) => list.map(p => p.id)

describe('publicationKind', () => {
  it.each([
    ['regional', 'local'],
    ['Regional daily', 'local'],
    ['european', 'international'],
    ['agency', 'international'],
    ['broadcaster', 'broadcaster'],
    ['Public broadcaster', 'broadcaster'],
    ['investigative', 'investigative'],
    ['magazine', 'magazine'],
    ['weekly', 'magazine'],
    ['business', 'specialist'],
    ['tech', 'specialist'],
    ['sport', 'specialist'],
    ['national', 'national'],
    [undefined, 'national'],
  ])('reads %s as %s', (kind, expected) => {
    expect(publicationKind({kind})).toBe(expected)
  })

  it('gives reach as local, national or international', () => {
    expect(publicationReach({kind: 'regional'})).toBe('local')
    expect(publicationReach({kind: 'agency'})).toBe('international')
    expect(publicationReach({kind: 'broadcaster'})).toBe('national')
  })
})

it('orders by followers, unknown counts last in registry order', () => {
  const ranked = byFollowers(
    [publisher('x'), publisher('y'), publisher('z')],
    new Map([['did:plc:z', 5]]),
  )
  expect(ids(ranked)).toEqual(['z', 'x', 'y'])
})

it('rotates by day, wrapping round', () => {
  expect(rotate([1, 2, 3], 0)).toEqual([1, 2, 3])
  expect(rotate([1, 2, 3], 4)).toEqual([2, 3, 1])
  expect(rotate([], 2)).toEqual([])
})

it('takes one from each country in turn, home country last', () => {
  const list = [
    publisher('de1', {country: 'de'}),
    publisher('de2', {country: 'de'}),
    publisher('fr1', {country: 'fr'}),
    publisher('it1', {country: 'it'}),
  ]
  expect(ids(acrossCountries(list, 'fr'))).toEqual(['de1', 'it1', 'fr1', 'de2'])
})

it('measures how much of the coverage is about a theme', () => {
  expect(themeShare(publisher('p', {themes: {a: 3, b: 1}}), 'a')).toBe(0.75)
  expect(themeShare(publisher('p'), 'a')).toBe(0)
})

describe('publicationSections', () => {
  const at = [
    publisher('wien', {country: 'at', language: 'de', kind: 'regional'}),
    publisher('a1', {country: 'at', language: 'de', kind: 'national'}),
    publisher('a2', {country: 'at', language: 'de', kind: 'broadcaster'}),
    publisher('a3', {country: 'at', language: 'de', kind: 'national'}),
  ]
  const broadcasters = ['fr', 'it', 'es'].map(country =>
    publisher(`b-${country}`, {
      country,
      language: country,
      kind: 'broadcaster',
    }),
  )
  const investigative = ['de', 'nl', 'pl'].map(country =>
    publisher(`i-${country}`, {
      country,
      language: country,
      kind: 'investigative',
      themes: {climate: 4, politics: 1},
    }),
  )
  const climate = ['c1', 'c2', 'c3'].map(id =>
    publisher(id, {
      country: 'de',
      language: 'de',
      kind: 'national',
      themes: {climate: 1, politics: 3},
    }),
  )
  const all = [...at, ...broadcasters, ...investigative, ...climate]
  const followers = new Map(all.map((p, i) => [p.did, (i + 1) * 10]))

  it('puts local titles first in the home country row', () => {
    const {recommended} = publicationSections({
      publishers: all,
      followers,
      country: 'AT',
      languages: ['de'],
    })
    expect(recommended[0].key).toBe('home-at')
    expect(recommended[0].size).toBe('medium')
    expect(recommended[0].publishers[0].id).toBe('wien')
    expect(ids(recommended[0].publishers)).toHaveLength(4)
  })

  it('puts titles from every other place the reader follows in one row, after home', () => {
    const {recommended} = publicationSections({
      publishers: [
        ...all,
        ...['d1', 'd2'].map(id =>
          publisher(id, {country: 'dk', language: 'da'}),
        ),
      ],
      followers,
      country: 'at',
      places: ['DE', 'at', 'dk'],
      languages: ['de', 'da'],
    })
    expect(recommended.map(s => s.key).slice(0, 2)).toEqual([
      'home-at',
      'places',
    ])
    const places = recommended.find(s => s.key === 'places')!
    expect(places.group).toEqual({type: 'places'})
    expect(places.size).toBe('small')
    expect(new Set(places.publishers.map(p => p.country))).toEqual(
      new Set(['de', 'dk']),
    )
  })

  it('leaves out the home row when the country has too few titles', () => {
    const {recommended} = publicationSections({
      publishers: all,
      followers,
      country: 'fr',
    })
    expect(recommended.find(s => s.group.type === 'home')).toBeUndefined()
  })

  it('ranks topic rows by how much of the coverage is the topic, in the reader’s languages', () => {
    const {recommended} = publicationSections({
      publishers: all,
      followers,
      languages: ['de-AT'],
      topics: ['climate'],
    })
    const row = recommended.find(s => s.key === 'topic-climate')!
    /* i-de leads (4 of 5 stories); the Dutch and Polish ones are left out. */
    expect(ids(row.publishers)).toEqual(['i-de', 'c3', 'c2', 'c1'])
  })

  it('suggests titles like the ones the reader follows, and puts follows last', () => {
    const {recommended} = publicationSections({
      publishers: all,
      followers,
      followed: new Set(['did:plc:a1']),
      country: 'at',
    })
    const similar = recommended.find(s => s.key === 'similar')!
    expect(ids(similar.publishers)).toEqual(['c3', 'c2', 'c1', 'a3'])
    const home = recommended.find(s => s.key === 'home-at')!
    expect(home.publishers.at(-1)!.id).toBe('a1')
  })

  it('shows the range popular the reader’s picks, across countries', () => {
    const {popular} = publicationSections({
      publishers: all,
      followers,
      country: 'at',
      languages: ['de', 'fr', 'it', 'es', 'nl', 'pl'],
    })
    const keys = popular.map(s => s.key)
    expect(keys).toContain('kind-broadcaster')
    expect(keys).toContain('kind-investigative')
    expect(keys[0]).toBe('mostFollowed')
    const broadcastRow = popular.find(s => s.key === 'kind-broadcaster')!
    /* Austria's own broadcaster comes after the other countries'. */
    expect(broadcastRow.publishers.at(-1)!.id).toBe('a2')
    expect(popular.every(s => s.size === 'small')).toBe(true)
  })

  it('recommends titles in the reader’s languages from other countries, and niche ones', () => {
    const {recommended} = publicationSections({
      publishers: all,
      followers,
      country: 'at',
      languages: ['de', 'nl', 'pl'],
    })
    const inGerman = recommended.find(s => s.key === 'readerLanguage-de')!
    expect(inGerman.publishers.every(p => p.country !== 'at')).toBe(true)
    expect(recommended.map(s => s.key)).toContain('niche')
  })

  it('moves titles already shown higher up to the end of a row', () => {
    const both = publisher('both', {themes: {a: 9, b: 9}})
    const onlyA = ['a1', 'a2'].map(id => publisher(id, {themes: {a: 1, c: 1}}))
    const onlyB = ['b1', 'b2'].map(id => publisher(id, {themes: {b: 1, c: 1}}))
    const {recommended} = publicationSections({
      publishers: [both, ...onlyA, ...onlyB],
      followers: new Map(),
      topics: ['a', 'b'],
    })
    expect(ids(recommended[0].publishers)).toEqual(['both', 'a1', 'a2'])
    expect(ids(recommended[1].publishers)).toEqual(['b1', 'b2', 'both'])
  })

  it('leads Popular and trending with the most followed and the busiest', () => {
    const {popular} = publicationSections({publishers: all, followers})
    expect(popular.slice(0, 2).map(s => s.key)).toEqual([
      'mostFollowed',
      'trending',
    ])
    const trending = popular[1]
    expect(trending.publishers[0].id).toBe('i-pl')
  })

  it('leaves titles in languages the reader doesn’t read out of every row', () => {
    const unknown = ['u1', 'u2', 'u3'].map(id =>
      publisher(id, {country: 'at', kind: 'magazine'}),
    )
    const {recommended, popular} = publicationSections({
      publishers: [...all, ...unknown],
      followers,
      country: 'at',
      languages: ['de'],
      topics: ['climate'],
    })
    const shown = [...recommended, ...popular].flatMap(s => s.publishers)
    expect(shown.length).toBeGreaterThan(0)
    expect(shown.every(p => !p.language || p.language === 'de')).toBe(true)
    /* Titles with no known language stay. */
    expect(ids(shown)).toContain('u1')
    /* Only one broadcaster writes in German: too few for a row. */
    expect(popular.map(s => s.key)).not.toContain('kind-broadcaster')
  })

  it('caps rows and has no Most followed row before counts load', () => {
    const many = Array.from({length: 30}, (_, i) =>
      publisher(`m${i}`, {kind: 'magazine'}),
    )
    const {popular} = publicationSections({
      publishers: many,
      followers: new Map(),
    })
    expect(popular.map(s => s.key)).toEqual(['kind-magazine'])
    expect(popular[0].publishers).toHaveLength(MAX_SECTION_SIZE)
  })
})

it('matches a search on name or domain', () => {
  const p = publisher('Der Standard', {domain: 'derstandard.at'})
  expect(matchesSearch(p, 'standard')).toBe(true)
  expect(matchesSearch(p, 'DERSTANDARD.AT')).toBe(true)
  expect(matchesSearch(p, 'zeit')).toBe(false)
  expect(matchesSearch(p, '  ')).toBe(true)
})

it('sorts A to Z', () => {
  expect(
    ids(byName([publisher('b'), publisher('Á'), publisher('c')], 'en')),
  ).toEqual(['Á', 'b', 'c'])
})
