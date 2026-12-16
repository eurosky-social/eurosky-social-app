import {type DutchThread} from '#/features/news/dutch/types'
import {editionAt, greetingName} from '../edition'
import {
  countriesOfPlaces,
  fittingCount,
  isBreaking,
  planTodayEdition,
  rankWithLocalBoost,
} from '../plan'

const NOW = new Date(2026, 11, 10, 9, 0).getTime()
const HOUR = 60 * 60 * 1000

function story(
  key: string,
  {
    outlets = 4,
    posts = 10,
    countries = ['fr'],
    ageHours = 2,
    firstAgeHours = 20,
    theme = null,
  }: {
    outlets?: number
    posts?: number
    countries?: string[]
    ageHours?: number
    firstAgeHours?: number
    theme?: string | null
  } = {},
): DutchThread {
  return {
    key,
    countries,
    theme,
    counts: {events: 1, posts, articles: outlets, outlets},
    lastSeen: new Date(NOW - ageHours * HOUR).toISOString(),
    firstSeen: new Date(NOW - firstAgeHours * HOUR).toISOString(),
  } as DutchThread
}

describe('editionAt', () => {
  it('is the morning edition from 05:00, next at 17:00', () => {
    const e = editionAt(new Date(2026, 11, 10, 5, 0))
    expect(e.kind).toBe('morning')
    expect(e.dayPart).toBe('morning')
    expect(e.next.getHours()).toBe(17)
    expect(e.next.getDate()).toBe(10)
  })
  it('greets the afternoon within the morning edition', () => {
    const e = editionAt(new Date(2026, 11, 10, 14, 30))
    expect(e.kind).toBe('morning')
    expect(e.dayPart).toBe('afternoon')
  })
  it('is the evening edition from 17:00, next at 05:00 tomorrow', () => {
    const e = editionAt(new Date(2026, 11, 10, 17, 0))
    expect(e.kind).toBe('evening')
    expect(e.next.getDate()).toBe(11)
    expect(e.next.getHours()).toBe(5)
  })
  it('is still the evening edition before 05:00, next the same day', () => {
    const e = editionAt(new Date(2026, 11, 11, 3, 0))
    expect(e.kind).toBe('evening')
    expect(e.next.getDate()).toBe(11)
    expect(e.next.getHours()).toBe(5)
  })
})

describe('greetingName', () => {
  it('takes the whole display name', () => {
    expect(greetingName('  Barry   Prendergast ')).toBe('Barry Prendergast')
    expect(greetingName('  ')).toBeUndefined()
    expect(greetingName(undefined)).toBeUndefined()
  })
})

describe('rankWithLocalBoost', () => {
  it('lifts a local story past a slightly bigger foreign one', () => {
    const foreign = story('foreign', {outlets: 10})
    const local = story('local', {outlets: 8, countries: ['de']})
    expect(
      rankWithLocalBoost([foreign, local], 'de', NOW).map(s => s.key),
    ).toEqual(['local', 'foreign'])
  })
  it('does not lift a local story past a much bigger one', () => {
    const big = story('big', {outlets: 30})
    const local = story('local', {outlets: 8, countries: ['DE']})
    expect(rankWithLocalBoost([local, big], 'de', NOW)[0].key).toBe('big')
  })
})

describe('isBreaking', () => {
  it('needs a new and widely covered story', () => {
    expect(isBreaking(story('a', {outlets: 12, firstAgeHours: 1}), NOW)).toBe(
      true,
    )
    expect(isBreaking(story('b', {outlets: 12, firstAgeHours: 6}), NOW)).toBe(
      false,
    )
    expect(isBreaking(story('c', {outlets: 3, firstAgeHours: 1}), NOW)).toBe(
      false,
    )
  })
})

describe('planTodayEdition', () => {
  it('shows each story once, in its first section, except the Most discussed ranking', () => {
    const shared = story('shared', {outlets: 20, countries: ['de']})
    const plan = planTodayEdition({
      top: [shared, story('t1'), story('t2')],
      place: [
        shared,
        story('p1', {countries: ['de']}),
        story('p2', {countries: ['fr']}),
      ],
      country: 'de',
      topics: [{slug: 'climate', stories: [story('t1'), story('c1')]}],
      discussed: [story('c1'), story('d1')],
      sport: [story('s1')],
      different: [
        {slug: 'science', stories: [story('d1')]},
        {slug: 'arts', stories: [story('a1')]},
      ],
      now: NOW,
    })
    expect(plan.breaking).toBeNull()
    expect(
      plan.sections.map(s => [s.id.kind, s.stories.map(x => x.key)]),
    ).toEqual([
      ['top', ['shared', 't1', 't2']],
      ['place', ['p1']],
      ['topic', ['c1']],
      ['discussed', ['c1', 'd1']],
      ['sport', ['s1']],
      ['different', ['a1']],
    ])
  })
  it('puts the other places together in one section, after Your place', () => {
    const plan = planTodayEdition({
      top: [story('t1')],
      place: [story('nl1', {countries: ['nl']})],
      country: 'nl',
      places: {
        countries: countriesOfPlaces(['ie', 'eu'], 'nl'),
        stories: [
          story('ie1', {countries: ['ie']}),
          story('us1', {countries: ['us']}),
          story('be1', {countries: ['be']}),
          story('fr1', {countries: ['fr']}),
        ],
      },
      topics: [],
      discussed: [],
      different: [],
      now: NOW,
    })
    expect(
      plan.sections.map(s => [s.id.kind, s.stories.map(x => x.key)]),
    ).toEqual([
      ['top', ['t1']],
      ['place', ['nl1']],
      ['places', ['ie1', 'be1', 'fr1']],
    ])
  })

  it('shows a section for every topic, and no sport unless given', () => {
    const plan = planTodayEdition({
      top: [],
      place: [],
      country: 'de',
      topics: ['a', 'b', 'c', 'd', 'e'].map(slug => ({
        slug,
        stories: [story(slug)],
      })),
      discussed: [],
      different: [],
      now: NOW,
    })
    expect(plan.sections.map(s => s.id.kind)).toEqual([
      'topic',
      'topic',
      'topic',
      'topic',
      'topic',
    ])
  })

  it('always fills Most discussed to ten, in rank order', () => {
    const ranked = Array.from({length: 12}, (_, i) => story(`d${i}`))
    const plan = planTodayEdition({
      top: ranked.slice(0, 5),
      place: [],
      topics: [],
      discussed: ranked,
      different: [],
      now: NOW,
    })
    const discussedSection = plan.sections.find(s => s.id.kind === 'discussed')
    expect(discussedSection?.stories.map(s => s.key)).toEqual(
      ranked.slice(0, 10).map(s => s.key),
    )
  })

  it('ends a section of cards on a whole row', () => {
    const plan = planTodayEdition({
      top: [],
      place: [],
      topics: [
        {slug: 'five', stories: ['1', '2', '3', '4', '5'].map(k => story(k))},
        {
          slug: 'nine',
          stories: Array.from({length: 9}, (_, i) => story(`n${i}`)),
        },
        {slug: 'two', stories: [story('x'), story('y')]},
      ],
      discussed: [],
      different: [],
      now: NOW,
    })
    expect(plan.sections.map(s => s.stories.length)).toEqual([3, 6, 2])
  })

  it('fits a short section to its shape', () => {
    expect(fittingCount(5, 'rows')).toBe(3)
    expect(fittingCount(7, 'rows')).toBe(6)
    expect(fittingCount(2, 'rows')).toBe(2)
    expect(fittingCount(6, 'lead')).toBe(5)
    expect(fittingCount(7, 'lead')).toBe(7)
  })

  it('lifts stories in the reader’s topics in Top stories', () => {
    const ranked = rankWithLocalBoost(
      [story('plain'), story('mine', {theme: 'science'})],
      'de',
      NOW,
      ['science'],
    )
    expect(ranked[0].key).toBe('mine')
  })

  it('has no local section when the reader’s country is unknown', () => {
    const plan = planTodayEdition({
      top: [story('t1')],
      place: [story('de1', {countries: ['de']})],
      topics: [],
      discussed: [],
      different: [],
      now: NOW,
    })
    expect(plan.sections.map(s => s.id.kind)).toEqual(['top'])
  })

  it('shows stories from followed publications after local news', () => {
    const plan = planTodayEdition({
      top: [story('t1')],
      place: [story('nl1', {countries: ['nl']})],
      country: 'nl',
      publications: [story('t1'), story('small1'), story('small2')],
      topics: [],
      discussed: [],
      different: [],
      now: NOW,
    })
    expect(
      plan.sections.map(s => [s.id.kind, s.stories.map(x => x.key)]),
    ).toEqual([
      ['top', ['t1']],
      ['place', ['nl1']],
      ['publications', ['small1', 'small2']],
    ])
  })

  it('pins a breaking lead above Top stories', () => {
    const plan = planTodayEdition({
      top: [story('news', {outlets: 15, firstAgeHours: 1}), story('t1')],
      place: [],
      country: 'de',
      topics: [],
      discussed: [],
      sport: [],
      different: [],
      now: NOW,
    })
    expect(plan.breaking?.key).toBe('news')
    expect(plan.sections[0].stories.map(s => s.key)).toEqual(['t1'])
  })
})

describe('countriesOfPlaces', () => {
  it('spreads the EU and continents into countries, without home or global', () => {
    const countries = countriesOfPlaces(['g', 'eu', 'ie', 'gb'], 'de')
    expect(countries).toContain('fr')
    expect(countries).toContain('gb')
    expect(countries).not.toContain('de')
    expect(countries).toHaveLength(27)
    expect(countriesOfPlaces(['g'])).toEqual([])
  })
})
