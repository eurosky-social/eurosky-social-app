import {
  breakdown,
  groupByOutlet,
  matchesFilter,
  outletsByArticles,
  outletsForFigures,
  uniqueArticles,
} from '../coverage'
import {article} from './fixtures'

const by = (slug: string, uri: string, country = 'gb', lang = 'en') =>
  article({uri, lang, outlet: {slug, did: null, name: slug, country}})

describe('groupByOutlet', () => {
  it('groups an outlet’s articles under its first appearance', () => {
    const groups = groupByOutlet([
      by('bfm', 'https://1'),
      by('rfi', 'https://2'),
      by('bfm', 'https://3'),
    ])
    expect(groups.map(g => [g.key, g.articles.map(a => a.uri)])).toEqual([
      ['bfm', ['https://1', 'https://3']],
      ['rfi', ['https://2']],
    ])
  })
})

describe('breakdown', () => {
  const articles = [
    by('a', 'https://1', 'fr', 'fr'),
    by('a', 'https://2', 'fr', 'fr'),
    by('b', 'https://3', 'fr', 'fr'),
    by('c', 'https://4', 'DE', 'de'),
  ]

  it('counts articles and outlets per country, most first', () => {
    expect(breakdown(articles, 'country')).toEqual([
      {code: 'fr', articles: 3, outlets: 2},
      {code: 'de', articles: 1, outlets: 1},
    ])
  })

  it('counts per language', () => {
    expect(breakdown(articles, 'language').map(r => r.code)).toEqual([
      'fr',
      'de',
    ])
  })
})

describe('matchesFilter', () => {
  it('matches country and language, and everything without a filter', () => {
    const a = by('x', 'https://1', 'NL', 'nl')
    expect(matchesFilter(a, null)).toBe(true)
    expect(matchesFilter(a, {kind: 'country', code: 'nl'})).toBe(true)
    expect(matchesFilter(a, {kind: 'language', code: 'fr'})).toBe(false)
  })
})

describe('outletsByArticles', () => {
  it('puts the outlets with most articles first', () => {
    const outlets = outletsByArticles([
      by('a', 'https://1'),
      by('b', 'https://2'),
      by('b', 'https://3'),
    ])
    expect(outlets.map(o => o.key)).toEqual(['b', 'a'])
  })
})

describe('outletsForFigures', () => {
  const withDid = (slug: string, uri: string, province: string | null = null) =>
    article({
      uri,
      province,
      outlet: {slug, did: `did:plc:${slug}`, name: slug, country: 'de'},
    })

  it('puts followed outlets first, then regional ones, then by articles', () => {
    const outlets = outletsForFigures(
      [
        withDid('big', 'https://1'),
        withDid('big', 'https://2'),
        withDid('big', 'https://3'),
        withDid('local', 'https://4', 'de-by'),
        withDid('followed', 'https://5'),
        withDid('mid', 'https://6'),
        withDid('mid', 'https://7'),
      ],
      did => did === 'did:plc:followed',
    )
    expect(outlets.map(o => o.key)).toEqual(['followed', 'local', 'big', 'mid'])
  })

  it('keeps the order outlets first appear in on a tie', () => {
    const outlets = outletsForFigures([
      withDid('first', 'https://1'),
      withDid('second', 'https://2'),
    ])
    expect(outlets.map(o => o.key)).toEqual(['first', 'second'])
  })
})

describe('uniqueArticles', () => {
  it('keeps each article once, by URL', () => {
    expect(
      uniqueArticles([
        by('a', 'https://1'),
        by('b', 'https://2'),
        by('a', 'https://1'),
      ]).map(a => a.uri),
    ).toEqual(['https://1', 'https://2'])
  })
})
