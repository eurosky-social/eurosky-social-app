import {withoutPublications} from '../excluded'
import {article, event, story} from './fixtures'

const outlet = (did: string) => ({
  slug: did,
  did,
  name: did,
  country: 'nl',
})
const a = article({uri: 'https://a', title: 'A', outlet: outlet('did:a')})
const b = article({uri: 'https://b', title: 'B', outlet: outlet('did:b')})
const c = article({uri: 'https://c', title: 'C', outlet: outlet('did:c')})

describe('withoutPublications', () => {
  it('leaves every story alone when nothing is excluded', () => {
    const stories = [story({lead: a, events: [event({lead: a})]})]
    expect(withoutPublications(stories, new Set())).toEqual(stories)
  })

  it('takes out the excluded articles and leads with the next one', () => {
    const [shown] = withoutPublications(
      [
        story({
          lead: a,
          events: [event({lead: a, articles: [b]}), event({lead: c})],
        }),
      ],
      new Set(['did:a']),
    )
    expect(shown.lead?.uri).toBe('https://b')
    expect(
      shown.events.flatMap(e => [e.lead, ...e.articles].map(x => x?.uri)),
    ).toEqual(['https://b', 'https://c'])
    expect(shown.events[0].headline).toBeNull()
  })

  it('drops an event with nothing left, and a story with nothing left', () => {
    const shown = withoutPublications(
      [
        story({key: 'only-a', lead: a, events: [event({lead: a})]}),
        story({
          key: 'mixed',
          lead: b,
          events: [event({lead: a}), event({lead: b})],
        }),
      ],
      new Set(['did:a']),
    )
    expect(shown.map(s => s.key)).toEqual(['mixed'])
    expect(shown[0].events).toHaveLength(1)
  })

  it('drops a story with no events whose lead is excluded', () => {
    expect(
      withoutPublications([story({lead: a, events: []})], new Set(['did:a'])),
    ).toEqual([])
  })
})
