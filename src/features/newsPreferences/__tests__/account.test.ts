import {makeDefaultNewsFeedPrefs} from '#/features/newsFeed/state/prefs'
import {fromAccount, hasNewsChoices, toAccount} from '../account'
import {DEFAULT_NEWS_PREFERENCES} from '../types'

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
  })

  it('round-trips the reader’s choices and keeps the news feed’s own', () => {
    const base = {
      ...makeDefaultNewsFeedPrefs(),
      regions: ['uk'],
      excludedDids: ['did:plc:x'],
    }
    const preferences = {
      ...DEFAULT_NEWS_PREFERENCES,
      home: 'nl',
      places: ['eu', 'ie'],
      languages: ['nl', 'en'],
      topics: ['tech', 'sport'],
      name: 'Barry',
      onboarded: 'done' as const,
      welcomed: true,
    }
    const saved = toAccount(preferences, base)
    expect(saved.regions).toEqual(['uk'])
    expect(saved.excludedDids).toEqual(['did:plc:x'])
    expect(fromAccount(saved)).toEqual(preferences)
  })

  it('does not read the news feed’s “all topics” as a topic', () => {
    const prefs = {
      ...makeDefaultNewsFeedPrefs(),
      topics: ['all'],
      onboarded: 'done' as const,
    }
    expect(fromAccount(prefs).topics).toEqual([])
  })
})
