import {
  makeDefaultNewsFeedPrefs,
  type NewsInterest,
} from '#/features/newsFeed/state/prefs'
import {
  fromAccount,
  hasNewsChoices,
  hasOldFields,
  regionOfInterest,
  toAccount,
} from '../account'
import {setupNux, welcomeNux} from '../flags'
import {CONTINENTS, EU_COUNTRIES} from '../places'
import {DEFAULT_NEWS_PREFERENCES} from '../types'

/** An interest as the news tab makes one. */
const interest = (
  id: string,
  countries: string[],
  more: Partial<NewsInterest> = {},
): NewsInterest => ({
  id,
  name: '',
  countries,
  subLocations: [],
  themes: [],
  excludedOutlets: [],
  strictOutlets: false,
  ...more,
})

jest.mock('#/state/session', () => ({}))

describe('news preferences on the account', () => {
  it('sees no choices in prefs the news feed alone wrote', () => {
    expect(hasNewsChoices(null)).toBe(false)
    expect(
      hasNewsChoices({...makeDefaultNewsFeedPrefs(), topics: ['tech']}),
    ).toBe(false)
    expect(
      hasNewsChoices({...makeDefaultNewsFeedPrefs(), onboarded: 'skipped'}),
    ).toBe(true)
    expect(
      hasNewsChoices({
        ...makeDefaultNewsFeedPrefs(),
        interests: [interest('x1', ['de'])],
      }),
    ).toBe(true)
    expect(
      hasNewsChoices({
        ...makeDefaultNewsFeedPrefs(),
        interests: [interest('x1', [], {themes: ['tech']})],
      }),
    ).toBe(false)
  })

  it('saves each place as an interest, in the news tab’s schema, and never a new Home', () => {
    const saved = toAccount(
      {
        ...DEFAULT_NEWS_PREFERENCES,
        places: ['nl', 'de', 'eu', 'g', 'c:asia'],
      },
      null,
    )
    expect(saved).not.toHaveProperty('home')
    expect(saved).not.toHaveProperty('places')
    expect(saved.interests.map(i => [i.id, i.countries.length])).toEqual([
      [expect.any(String), 1],
      [expect.any(String), 1],
      ['eu', EU_COUNTRIES.length],
      ['001', 0],
      ['142', CONTINENTS.asia.length],
    ])
    expect(saved.interests.some(i => i.id === 'home')).toBe(false)
    expect(saved.interests[0].countries).toEqual(['nl'])
    expect(saved.interests[1].countries).toEqual(['de'])
    for (const i of saved.interests) {
      expect(i).toMatchObject({name: '', subLocations: [], themes: []})
    }
  })

  it('keeps interest ids and the news tab’s settings across saves', () => {
    const preferences = {
      ...DEFAULT_NEWS_PREFERENCES,
      places: ['nl', 'de', 'eu'],
    }
    const once = toAccount(preferences, null)
    const home = {...once.interests[0], themes: ['tech']}
    const twice = toAccount(preferences, {
      ...once,
      interests: [home, ...once.interests.slice(1)],
    })
    expect(twice.interests).toEqual([home, ...once.interests.slice(1)])
  })

  it('reads the news tab’s interests as places and edits them in place', () => {
    const tab = interest('tab1', ['de', 'fr'], {
      subLocations: ['fr-bretagne'],
      themes: ['sport'],
    })
    const everywhere = interest('tab2', [], {themes: ['tech']})
    const base = {
      ...makeDefaultNewsFeedPrefs(),
      interests: [tab, everywhere],
    }
    const read = fromAccount(base, [])
    expect(read.places).toEqual(['de', 'fr'])

    const saved = toAccount({...read, places: ['de', 'it']}, base)
    expect(saved.interests).toEqual([
      {...tab, countries: ['de'], subLocations: []},
      everywhere,
      expect.objectContaining({countries: ['it']}),
    ])
    expect(fromAccount(saved, []).places).toEqual(['de', 'it'])
  })

  it('drops a place’s interest when the reader takes the place out', () => {
    const base = toAccount(
      {...DEFAULT_NEWS_PREFERENCES, places: ['nl', 'de', 'eu']},
      null,
    )
    const saved = toAccount({...DEFAULT_NEWS_PREFERENCES, places: []}, base)
    expect(saved.interests).toEqual([])
  })

  it('saves no topics as all topics, so the news tab stays set up', () => {
    const saved = toAccount({...DEFAULT_NEWS_PREFERENCES, topics: []}, null)
    expect(saved.topics).toEqual(['all'])
    expect(fromAccount(saved, []).topics).toEqual([])
    expect(
      toAccount({...DEFAULT_NEWS_PREFERENCES, topics: ['tech']}, null).topics,
    ).toEqual(['tech'])
  })

  it('reads Home as the first place, with countries the news tab added to it', () => {
    const home = interest('home', ['nl', 'be'], {themes: ['sport']})
    const base = {...makeDefaultNewsFeedPrefs(), interests: [home]}
    const read = fromAccount(base, [])
    expect(read).toEqual({...DEFAULT_NEWS_PREFERENCES, places: ['nl', 'be']})
    expect(read).not.toHaveProperty('home')
    expect(toAccount(read, base).interests).toEqual([home])
    expect(toAccount({...read, places: ['nl']}, base).interests).toEqual([
      {...home, countries: ['nl']},
    ])
  })

  it('keeps Home for Mu Social while its country is a place, and clears it when taken out', () => {
    const home = interest('home', ['nl'], {themes: ['sport']})
    const base = {...makeDefaultNewsFeedPrefs(), interests: [home]}
    const kept = toAccount(
      {...DEFAULT_NEWS_PREFERENCES, places: ['nl', 'de']},
      base,
    )
    expect(kept.interests[0]).toEqual(home)
    const cleared = toAccount(
      {...DEFAULT_NEWS_PREFERENCES, places: ['de']},
      base,
    )
    expect(cleared.interests.some(i => i.id === 'home')).toBe(false)
    expect(cleared.interests.map(i => i.countries)).toEqual([['de']])
  })

  it('names the news app’s regions for the news tab', () => {
    expect(regionOfInterest('eu')).toBe('eu')
    expect(regionOfInterest('001')).toBe('g')
    expect(regionOfInterest('150')).toBe('c:europe')
    expect(regionOfInterest('home')).toBeUndefined()
  })

  it('never moves Home to a new country: a new place is just a place', () => {
    const base = {
      ...makeDefaultNewsFeedPrefs(),
      interests: [interest('home', ['nl'], {subLocations: ['nl-utrecht']})],
    }
    const saved = toAccount({...DEFAULT_NEWS_PREFERENCES, places: ['be']}, base)
    expect(saved.interests.some(i => i.id === 'home')).toBe(false)
    expect(saved.interests.map(i => i.countries)).toEqual([['be']])
  })

  it('moves places saved in the old fields to interests', () => {
    const old = {
      ...makeDefaultNewsFeedPrefs(),
      home: 'nl',
      places: ['nl', 'de', 'c:europe'],
      interests: [interest('tab1', ['fr'])],
    }
    const read = fromAccount(old, [])
    expect(read).toMatchObject({places: ['nl', 'fr', 'de', 'c:europe']})
    const saved = toAccount(read, old)
    expect(hasOldFields(saved)).toBe(false)
    expect(saved.interests.map(i => i.id)).toEqual([
      'tab1',
      expect.any(String),
      expect.any(String),
      '150',
    ])
    expect(fromAccount(saved, [])).toMatchObject({
      places: ['fr', 'nl', 'de', 'c:europe'],
    })
  })

  it('round-trips the reader’s choices and keeps the news feed’s own', () => {
    const base = {
      ...makeDefaultNewsFeedPrefs(),
      regions: ['uk'],
      excludedDids: ['did:plc:x'],
    }
    const preferences = {
      ...DEFAULT_NEWS_PREFERENCES,
      places: ['nl', 'eu', 'ie'],
      languages: ['nl', 'en'],
      topics: ['tech', 'sport'],
      onboarded: 'done' as const,
      welcomed: true,
    }
    const saved = toAccount(preferences, base)
    expect(saved.regions).toEqual(['uk'])
    expect(saved.excludedDids).toEqual(['did:plc:x'])
    expect(fromAccount(saved, [setupNux('done'), welcomeNux()])).toEqual(
      preferences,
    )
  })

  it('keeps setup and the welcome out of the prefs, as flags', () => {
    const saved = toAccount(
      {...DEFAULT_NEWS_PREFERENCES, onboarded: 'skipped', welcomed: false},
      null,
    )
    expect(saved).not.toHaveProperty('onboarded')
    expect(saved).not.toHaveProperty('welcomed')
    expect(fromAccount(saved, [setupNux('skipped')])).toMatchObject({
      onboarded: 'skipped',
      welcomed: false,
    })
  })

  it('drops the old fields when saving', () => {
    const old = {
      ...makeDefaultNewsFeedPrefs(),
      name: 'Barry',
      onboarded: 'done' as const,
      welcomed: true,
    }
    expect(hasOldFields(old)).toBe(true)
    const saved = toAccount(fromAccount(old, []), old)
    expect(hasOldFields(saved)).toBe(false)
  })

  it('reads the old fields until they are moved to the flags', () => {
    const old = {
      ...makeDefaultNewsFeedPrefs(),
      onboarded: 'done' as const,
      welcomed: false,
    }
    expect(fromAccount(old, [])).toMatchObject({
      onboarded: 'done',
      welcomed: false,
    })
  })

  it('does not read the news feed’s “all topics” as a topic', () => {
    const prefs = {
      ...makeDefaultNewsFeedPrefs(),
      topics: ['all'],
      onboarded: 'done' as const,
    }
    expect(fromAccount(prefs, []).topics).toEqual([])
  })
})
