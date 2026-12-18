/**
 * The places a reader can follow: global news, the EU, continents and
 * countries. No states or cities yet.
 *
 * HOOK(onboarding, EUR-777): continents and their countries are a fixed list
 * here. The news service's `/api/places` lists the countries (and Dutch
 * provinces) it covers; use it to mark places with no coverage and to add
 * regions when the service has them.
 */

export const GLOBAL = 'g'
export const EU = 'eu'

export type ContinentId =
  'europe' | 'africa' | 'asia' | 'namerica' | 'samerica' | 'oceania'

/** The 27 member states, the only countries the place lists show unasked. */
export const EU_COUNTRIES = [
  'at',
  'be',
  'bg',
  'cy',
  'cz',
  'de',
  'dk',
  'ee',
  'es',
  'fi',
  'fr',
  'gr',
  'hr',
  'hu',
  'ie',
  'it',
  'lt',
  'lu',
  'lv',
  'mt',
  'nl',
  'pl',
  'pt',
  'ro',
  'se',
  'si',
  'sk',
] as const

export const CONTINENTS: Record<ContinentId, readonly string[]> = {
  europe: [
    ...EU_COUNTRIES,
    'ad',
    'al',
    'ba',
    'by',
    'ch',
    'gb',
    'is',
    'li',
    'mc',
    'md',
    'me',
    'mk',
    'no',
    'rs',
    'sm',
    'tr',
    'ua',
    'va',
    'xk',
  ],
  africa:
    'dz ao bj bw bf bi cm cv cf td km cd cg ci dj eg gq er sz et ga gm gh gn gw ke ls lr ly mg mw ml mr mu ma mz na ne ng rw st sn sc sl so za ss sd tz tg tn ug zm zw'.split(
      ' ',
    ),
  asia: 'af am az bh bd bt bn kh cn ge in id ir iq il jp jo kz kw kg la lb my mv mn mm np kp om pk ps ph qa sa sg kr lk sy tw tj th tl tm ae uz vn ye'.split(
    ' ',
  ),
  namerica:
    'ag bs bb bz ca cr cu dm do sv gd gt ht hn jm mx ni pa kn lc vc tt us'.split(
      ' ',
    ),
  samerica: 'ar bo br cl co ec gy py pe sr uy ve'.split(' '),
  oceania: 'au fj ki mh fm nr nz pw pg ws sb to tv vu'.split(' '),
}

export const CONTINENT_IDS = Object.keys(CONTINENTS) as ContinentId[]

const CONTINENT_OF = new Map<string, ContinentId>(
  CONTINENT_IDS.flatMap(id => CONTINENTS[id].map(c => [c, id] as const)),
)

/** Neighbours and close ties, for suggesting the next place to add. */
const NEAR: Record<string, readonly string[]> = {
  at: ['de', 'it', 'ch', 'hu', 'cz', 'si'],
  be: ['nl', 'fr', 'de', 'lu'],
  bg: ['ro', 'gr', 'tr'],
  cz: ['de', 'sk', 'pl', 'at'],
  de: ['nl', 'pl', 'fr', 'at', 'dk', 'cz', 'ch'],
  dk: ['de', 'se', 'no'],
  ee: ['fi', 'lv', 'se'],
  es: ['pt', 'fr', 'it'],
  fi: ['se', 'ee', 'no'],
  fr: ['be', 'es', 'it', 'de', 'ch'],
  gb: ['ie', 'fr', 'nl'],
  gr: ['cy', 'bg', 'it'],
  hr: ['si', 'hu', 'it'],
  hu: ['at', 'sk', 'ro'],
  ie: ['gb', 'fr'],
  it: ['fr', 'at', 'si', 'ch', 'es'],
  lt: ['lv', 'pl'],
  lu: ['be', 'fr', 'de'],
  lv: ['lt', 'ee'],
  nl: ['be', 'de', 'gb', 'lu'],
  pl: ['de', 'cz', 'ua', 'lt'],
  pt: ['es', 'fr'],
  ro: ['md', 'hu', 'bg'],
  se: ['dk', 'fi', 'no'],
  si: ['at', 'hr', 'it'],
  sk: ['cz', 'hu', 'at'],
}

/** Big European countries, to round out suggestions. */
const LARGE = ['de', 'fr', 'es', 'it', 'pl', 'nl', 'gb'] as const

/** Languages news is commonly published in, per country, the main one first. */
export const COUNTRY_LANGUAGES: Record<string, readonly string[]> = {
  at: ['de'],
  be: ['nl', 'fr', 'de'],
  bg: ['bg'],
  ch: ['de', 'fr', 'it'],
  cy: ['el', 'tr'],
  cz: ['cs'],
  de: ['de'],
  dk: ['da'],
  ee: ['et'],
  es: ['es', 'ca'],
  fi: ['fi', 'sv'],
  fr: ['fr'],
  gb: ['en'],
  gr: ['el'],
  hr: ['hr'],
  hu: ['hu'],
  ie: ['en', 'ga'],
  is: ['is'],
  it: ['it'],
  lt: ['lt'],
  lu: ['lb', 'fr', 'de'],
  lv: ['lv'],
  mt: ['mt', 'en'],
  nl: ['nl'],
  no: ['nb'],
  pl: ['pl'],
  pt: ['pt'],
  ro: ['ro'],
  rs: ['sr'],
  se: ['sv'],
  si: ['sl'],
  sk: ['sk'],
  tr: ['tr'],
  ua: ['uk'],
  us: ['en'],
  ca: ['en', 'fr'],
  au: ['en'],
  br: ['pt'],
  mx: ['es'],
  ar: ['es'],
}

/** Every language the language search offers. */
export const NEWS_LANGUAGES = [
  'en',
  'nl',
  'de',
  'fr',
  'es',
  'it',
  'pt',
  'pl',
  'da',
  'sv',
  'nb',
  'fi',
  'cs',
  'sk',
  'sl',
  'hr',
  'hu',
  'ro',
  'bg',
  'el',
  'et',
  'lv',
  'lt',
  'ga',
  'mt',
  'lb',
  'ca',
  'uk',
  'tr',
  'sr',
  'is',
  'ar',
] as const

export type PlaceKind = 'global' | 'union' | 'continent' | 'country'

export function placeKind(id: string): PlaceKind {
  if (id === GLOBAL) return 'global'
  if (id === EU) return 'union'
  if (id.startsWith('c:')) return 'continent'
  return 'country'
}

export function isCountry(id: string) {
  return placeKind(id) === 'country' && CONTINENT_OF.has(id)
}

export function continentOf(country: string): ContinentId | undefined {
  return CONTINENT_OF.get(country)
}

export function isEuCountry(country: string) {
  return (EU_COUNTRIES as readonly string[]).includes(country)
}

/** Every country the pickers know, in no particular order. */
export function allCountries(): string[] {
  return [...CONTINENT_OF.keys()]
}

/** A flag emoji for a country code, or the EU flag for `eu`. */
export function flagOf(id: string): string | undefined {
  if (!/^[a-z]{2}$/.test(id)) return undefined
  return String.fromCodePoint(
    ...[...id.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65),
  )
}

/** A globe for global news and continents, facing the right way. */
export function globeOf(id: string) {
  if (id === 'c:asia' || id === 'c:oceania') return '🌏'
  if (id === 'c:namerica' || id === 'c:samerica') return '🌎'
  return '🌍'
}

/**
 * Up to `max` places to suggest under the place picker: the country the
 * reader is in first, when we know it, then the EU, neighbours of that
 * country and of their places, then big European countries, with global
 * news a few in. Never one already chosen.
 */
export function suggestPlaces({
  places,
  here,
  max = 6,
}: {
  places: readonly string[]
  /**
   * The country the reader is in: from the location they shared, else a
   * guess from the device's region setting. Never added for them.
   */
  here?: string
  max?: number
}): string[] {
  const out: string[] = []
  const add = (id: string) => {
    if (out.length >= max) return
    if (places.includes(id) || out.includes(id)) return
    out.push(id)
  }
  if (here && isCountry(here)) add(here)
  /* The EU is where most readers start, so it comes next. */
  add(EU)
  for (const place of [here, ...places]) {
    if (!place) continue
    for (const near of NEAR[place] ?? []) add(near)
  }
  for (const large of LARGE) add(large)
  if (!places.includes(GLOBAL) && out.length >= 4) {
    out.splice(4, 0, GLOBAL)
    out.length = Math.min(out.length, max)
  } else {
    add(GLOBAL)
  }
  return out
}

/**
 * Languages to suggest, leaving out those chosen: first the reader's own
 * (their app and device languages), then those of the places they follow,
 * each with the place that suggested it. Their own come with no place.
 */
export function suggestLanguages({
  places,
  languages,
  own = [],
  max = 6,
}: {
  places: readonly string[]
  languages: readonly string[]
  /** The reader's app and device languages, most likely first. */
  own?: readonly string[]
  max?: number
}): {language: string; from?: string}[] {
  const out: {language: string; from?: string}[] = []
  for (const code of own) {
    const language = code.split(/[-_]/)[0].toLowerCase()
    if (out.length >= max) return out
    if (languages.includes(language)) continue
    if (out.some(o => o.language === language)) continue
    out.push({language})
  }
  for (const place of places) {
    for (const language of COUNTRY_LANGUAGES[place] ?? []) {
      if (out.length >= max) return out
      if (languages.includes(language)) continue
      if (out.some(o => o.language === language)) continue
      out.push({language, from: place})
    }
  }
  return out
}

/** Lower case, without accents, for matching what the reader types. */
export function fold(text: string) {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/**
 * Places matching `query` by name, best first: a name that starts with it,
 * then a word that does, then the name in the country's own language, then
 * anywhere in the name. Continents, the EU and global news come first among
 * equals, then EU countries.
 */
export function searchPlaces(
  query: string,
  {
    nameOf,
    localNameOf,
    countriesOnly = false,
    max = 9,
  }: {
    nameOf: (id: string) => string
    /** The place's name in its own language, such as Deutschland. */
    localNameOf?: (id: string) => string | undefined
    countriesOnly?: boolean
    max?: number
  },
): string[] {
  const q = fold(query)
  if (!q) return []
  const ids = [
    ...(countriesOnly ? [] : [GLOBAL, EU, ...CONTINENT_IDS.map(c => `c:${c}`)]),
    ...allCountries(),
  ]
  return ids
    .map(id => {
      const name = fold(nameOf(id))
      const local = fold(localNameOf?.(id) ?? '')
      const hit = name.startsWith(q)
        ? 3
        : name.split(/[\s-]+/).some(word => word.startsWith(q)) ||
            (local && local.startsWith(q))
          ? 2
          : name.includes(q)
            ? 1
            : 0
      const bonus = !isCountry(id) ? 0.5 : isEuCountry(id) ? 0.2 : 0
      return {id, name, score: hit ? hit + bonus : 0}
    })
    .filter(x => x.score > 0)
    .sort((x, y) => y.score - x.score || x.name.localeCompare(y.name))
    .slice(0, max)
    .map(x => x.id)
}

/** Languages matching `query` by their English or their own name. */
export function searchLanguages(
  query: string,
  {
    nameOf,
    ownNameOf,
  }: {nameOf: (l: string) => string; ownNameOf: (l: string) => string},
  max = 8,
): string[] {
  const q = fold(query)
  if (!q) return []
  return NEWS_LANGUAGES.filter(
    l => fold(nameOf(l)).startsWith(q) || fold(ownNameOf(l)).startsWith(q),
  ).slice(0, max)
}
