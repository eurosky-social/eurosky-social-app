import {AppLanguage} from '#/locale/languages'
import {frontPageBlocks, STORIES_PER_TOPIC} from '../logic/frontPage'
import {type Selection} from '../types'

const reader: Selection = {
  appLanguage: AppLanguage.en,
  newsLanguages: ['de', 'en'],
  topics: [],
  places: [],
  follows: [],
}
const places = ['iso:DE', 'm49:150']

it('starts empty until a topic is picked', () => {
  expect(frontPageBlocks(reader, places)).toEqual([])
})

it('adds a block of stories per topic, in tap order', () => {
  const blocks = frontPageBlocks(
    {...reader, topics: ['medtop:15000000', 'medtop:11000000']},
    places,
  )
  expect(blocks.map(b => b.topic)).toEqual([
    'medtop:15000000',
    'medtop:11000000',
  ])
  for (const block of blocks) {
    expect(block.stories).toHaveLength(STORIES_PER_TOPIC)
    for (const story of block.stories) expect(story.topic).toBe(block.topic)
  }
})

it('never changes earlier blocks when a topic is added', () => {
  const one = frontPageBlocks({...reader, topics: ['medtop:11000000']}, places)
  const two = frontPageBlocks(
    {...reader, topics: ['medtop:11000000', 'medtop:04000000']},
    places,
  )
  expect(two[0]).toEqual(one[0])
})

it('shows each story once and keeps to the news languages', () => {
  const blocks = frontPageBlocks(
    {
      ...reader,
      topics: ['medtop:11000000', 'medtop:16000000', 'medtop:04000000'],
    },
    places,
  )
  const ids = blocks.flatMap(b => b.stories.map(s => s.id))
  expect(new Set(ids).size).toBe(ids.length)
  for (const block of blocks) {
    for (const story of block.stories)
      expect(['de', 'en']).toContain(story.language)
  }
})

it('puts stories from the reader’s places first', () => {
  const [block] = frontPageBlocks({...reader, topics: ['medtop:11000000']}, [
    'iso:DE',
  ])
  expect(block.stories[0].placeId).toMatch(/^(iso:DE|geonames:)/)
})

it('falls back to the app language for a thin news language', () => {
  const [block] = frontPageBlocks(
    {...reader, newsLanguages: ['el'], topics: ['medtop:15000000']},
    places,
  )
  expect(block.stories.length).toBeGreaterThan(0)
})

it('mixes voices: no author twice in a block when others are available', () => {
  for (const topic of [
    'medtop:15000000',
    'medtop:11000000',
    'medtop:04000000',
  ] as const) {
    const [block] = frontPageBlocks({...reader, topics: [topic]}, places)
    const authors = block.stories.map(s => s.authorDid)
    expect(new Set(authors).size).toBe(authors.length)
  }
})
