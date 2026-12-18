import {AppLanguage} from '#/locale/languages'
import {QUICK_LANGUAGES} from '../data/languages'
import {STORIES, toPostArticle} from '../data/stories'
import {
  languageSample,
  sampleHeadline,
  storiesFor,
  topicTags,
} from '../logic/stories'
import {type Selection} from '../types'

function selection(overrides: Partial<Selection> = {}): Selection {
  return {
    appLanguage: AppLanguage.en,
    newsLanguages: [],
    topics: [],
    places: [],
    follows: [],
    ...overrides,
  }
}

describe('fake stories', () => {
  it('builds a PostArticle the front page can feature', () => {
    const story = STORIES.find(s => s.hasImage)!
    const article = toPostArticle(story)
    expect(article.title).toBe(story.headline)
    expect(article.description).toBe(story.standfirst)
    expect(article.image).toBe(
      `https://picsum.photos/seed/${story.id}/1200/800`,
    )
    expect(article.item.post.uri).toMatch(/^at:\/\/did:plc:fake/)
    expect(article.item.moderation.ui('contentList').filter).toBe(false)
  })

  it('leaves the image off stories without one', () => {
    const story = STORIES.find(s => !s.hasImage)!
    expect(toPostArticle(story).image).toBeUndefined()
  })

  it('has enough English and German stories for every topic', () => {
    for (const language of ['en', 'de']) {
      const topics = new Set(
        STORIES.filter(s => s.language === language).map(s => s.topic),
      )
      expect(topics.size).toBe(17)
    }
  })

  it('has unique ids', () => {
    expect(new Set(STORIES.map(s => s.id)).size).toBe(STORIES.length)
  })
})

describe('storiesFor', () => {
  it('fills thin languages with app-language stories and reports them', () => {
    const result = storiesFor(selection({newsLanguages: ['pl']}))
    expect(result.thinLanguages).toEqual(['pl'])
    expect(result.stories.some(s => s.language === 'en')).toBe(true)
    expect(result.stories.some(s => s.language === 'pl')).toBe(true)
  })

  it('returns stories even with everything empty', () => {
    expect(storiesFor(selection()).stories.length).toBeGreaterThan(10)
  })

  it('keeps to the chosen languages', () => {
    const {stories, thinLanguages} = storiesFor(
      selection({newsLanguages: ['de'], topics: ['medtop:15000000']}),
    )
    expect(thinLanguages).toEqual([])
    expect(stories.length).toBeGreaterThan(0)
    for (const s of stories) expect(s.language).toBe('de')
  })

  it('ranks stories matching a topic and a place first', () => {
    const topics = [
      'medtop:15000000',
      'medtop:12000000',
      'medtop:17000000',
    ] as const
    const {stories} = storiesFor(
      selection({
        newsLanguages: ['de'],
        topics: [...topics],
        places: ['iso:AT'],
      }),
    )
    const inAustria = (id: string) =>
      id === 'iso:AT' ||
      id.startsWith('iso:AT-') ||
      [
        'geonames:2761369',
        'geonames:2778067',
        'geonames:2772400',
        'geonames:2766824',
        'geonames:2775220',
      ].includes(id)
    const rank = (s: (typeof stories)[number]) =>
      ((topics as readonly string[]).includes(s.topic) ? 2 : 0) +
      (inAustria(s.placeId) ? 1 : 0)
    expect(rank(stories[0])).toBe(3)
    const ranks = stories.map(rank)
    expect(ranks).toEqual([...ranks].sort((x, y) => y - x))
  })

  it('treats topics and places as separate interests', () => {
    const {stories} = storiesFor(
      selection({
        newsLanguages: ['de'],
        topics: ['medtop:15000000'],
        places: ['geonames:2867714'],
      }),
    )
    expect(stories.some(s => s.placeId === 'geonames:2867714')).toBe(true)
    expect(
      stories.some(
        s => s.topic === 'medtop:15000000' && s.placeId !== 'geonames:2867714',
      ),
    ).toBe(true)
  })

  it('adds at most three of each parent’s other stories for a city', () => {
    const religion = 'medtop:12000000'
    const {stories} = storiesFor(
      selection({
        newsLanguages: ['de'],
        topics: [religion, 'medtop:17000000', 'medtop:09000000'],
        places: ['geonames:2867714'],
      }),
    )
    const extra = (place: string) =>
      stories.filter(
        s =>
          s.placeId === place &&
          ![religion, 'medtop:17000000', 'medtop:09000000'].includes(s.topic),
      ).length
    expect(extra('iso:DE')).toBeLessThanOrEqual(3)
    expect(extra('iso:DE-BY')).toBeLessThanOrEqual(3)
    expect(extra('iso:DE')).toBeGreaterThan(0)
  })
})

describe('topic tile helpers', () => {
  it('picks a headline in the first news language, else the app language', () => {
    const de = sampleHeadline(
      'medtop:15000000',
      selection({newsLanguages: ['de', 'en']}),
    )
    expect(
      STORIES.some(
        s =>
          s.headline === de &&
          s.language === 'de' &&
          s.topic === 'medtop:15000000',
      ),
    ).toBe(true)
    const en = sampleHeadline('medtop:15000000', selection())
    expect(STORIES.find(s => s.headline === en)?.language).toBe('en')
  })

  it('tags popular topics for the device country and trending ones everywhere', () => {
    expect(topicTags('medtop:11000000', 'iso:DE')).toEqual(['popular'])
    expect(topicTags('medtop:16000000', 'iso:DE')).toEqual([
      'popular',
      'trending',
    ])
    expect(topicTags('medtop:11000000', 'iso:PL')).toEqual([])
    expect(topicTags('medtop:06000000')).toEqual(['trending'])
  })
})

describe('language samples', () => {
  it('has a headline and a count for every quick-pick language', () => {
    for (const language of QUICK_LANGUAGES) {
      const sample = languageSample(language.code)
      expect(sample?.story.language).toBe(language.code)
      expect(sample?.account.did).toBe(sample?.story.authorDid)
      expect(sample?.count).toBeGreaterThan(0)
    }
  })

  it('has nothing for a language without stories', () => {
    expect(languageSample('gl')).toBeUndefined()
  })
})

describe('thin languages, page-aware', () => {
  it('fills a French-only page and says French is thin', () => {
    const r = storiesFor(selection({newsLanguages: ['fr']}))
    expect(r.thinLanguages).toEqual(['fr'])
    expect(r.fillLanguage).toBe('en')
    expect(r.stories.length).toBeGreaterThanOrEqual(30)
  })

  it('falls back to English when the app language is thin too', () => {
    const r = storiesFor(
      selection({appLanguage: AppLanguage.ro, newsLanguages: ['pl']}),
    )
    expect(r.fillLanguage).toBe('en')
    expect(r.stories.length).toBeGreaterThanOrEqual(30)
  })

  it('has at least three stories in every quick-pick language', () => {
    for (const language of QUICK_LANGUAGES) {
      expect(
        STORIES.filter(s => s.language === language.code).length,
      ).toBeGreaterThanOrEqual(3)
    }
  })
})
