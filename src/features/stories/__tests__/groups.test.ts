import {buildStoryGroups, takeGroup} from '../groups'
import {story} from './fixtures'

const NOW = Date.parse('2026-12-09T12:00:00Z')
const fresh = new Date(NOW).toISOString()

/** Stories `prefix0`..`prefixN`, most important first. */
function stories(prefix: string, count: number, start = 0) {
  return Array.from({length: count}, (_, i) =>
    story({
      key: `${prefix}${start + i}`,
      counts: {events: 1, articles: 10, outlets: 100 - start - i, posts: 0},
      lastSeen: fresh,
    }),
  )
}
const keys = (list: {key: string}[]) => list.map(s => s.key)

describe('takeGroup', () => {
  it('takes the most important stories not shown yet', () => {
    const shown = new Set(['b0'])
    const taken = takeGroup(stories('b', 4), shown, {size: 2, now: NOW})
    expect(keys(taken)).toEqual(['b1', 'b2'])
    expect([...shown]).toEqual(['b0', 'b1', 'b2'])
  })

  it('reranks by importance', () => {
    const list = stories('b', 3).reverse()
    expect(keys(takeGroup(list, new Set(), {now: NOW}))).toEqual([
      'b0',
      'b1',
      'b2',
    ])
  })
})

describe('buildStoryGroups', () => {
  it('lays out Top stories, Most discussed, themes, then More stories', () => {
    const {groups, complete} = buildStoryGroups({
      biggest: stories('b', 40),
      discussed: stories('d', 10),
      themes: [{slug: 'sport', stories: stories('s', 5)}],
      now: NOW,
    })
    expect(complete).toBe(true)
    expect(groups.map(g => g.id)).toEqual([
      {kind: 'biggest'},
      {kind: 'discussed'},
      {kind: 'theme', slug: 'sport'},
      {kind: 'more'},
      {kind: 'more'},
      {kind: 'more'},
    ])
    expect(keys(groups[0].stories)).toEqual(keys(stories('b', 10)))
    expect(groups[2].stories).toHaveLength(5)
    expect(keys(groups[3].stories)[0]).toBe('b10')
  })

  it('never shows a story twice', () => {
    const shared = stories('b', 30)
    const {groups} = buildStoryGroups({
      biggest: shared,
      discussed: [...shared.slice(5, 12), ...stories('d', 5)],
      themes: [{slug: 'politics', stories: shared.slice(0, 15)}],
      now: NOW,
    })
    const all = groups.flatMap(g => keys(g.stories))
    expect(new Set(all).size).toBe(all.length)
    expect(new Set(all)).toEqual(
      new Set([...keys(shared), ...keys(stories('d', 5))]),
    )
  })

  it('skips a theme group with fewer than three stories left', () => {
    const big = stories('b', 10)
    const {groups} = buildStoryGroups({
      biggest: big,
      discussed: [],
      themes: [
        {
          slug: 'mostly-shown',
          stories: [...big.slice(0, 8), ...stories('t', 2)],
        },
        {slug: 'kept', stories: stories('k', 3)},
      ],
      now: NOW,
    })
    expect(groups.map(g => g.id)).toEqual([
      {kind: 'biggest'},
      {kind: 'theme', slug: 'kept'},
    ])
  })

  it('stops at the first group still loading', () => {
    const {groups, complete} = buildStoryGroups({
      biggest: stories('b', 20),
      discussed: stories('d', 10),
      themes: [
        {slug: 'loaded', stories: stories('l', 4)},
        {slug: 'loading', stories: undefined},
        {slug: 'after', stories: stories('a', 4)},
      ],
      now: NOW,
    })
    expect(complete).toBe(false)
    expect(groups.map(g => g.id.kind)).toEqual([
      'biggest',
      'discussed',
      'theme',
    ])
  })

  it('waits for the theme list before More stories', () => {
    const {groups, complete} = buildStoryGroups({
      biggest: stories('b', 30),
      discussed: [],
      themes: undefined,
      now: NOW,
    })
    expect(complete).toBe(false)
    expect(groups.map(g => g.id.kind)).toEqual(['biggest'])
  })

  it('has nothing before Top stories loads', () => {
    expect(
      buildStoryGroups({biggest: undefined, discussed: [], themes: []}),
    ).toEqual({groups: [], complete: false})
  })
})
