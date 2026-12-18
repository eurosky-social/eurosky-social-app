import {AppLanguage} from '#/locale/languages'
import {initialState, reduce, SOCIAL_PERSONA, STEPS} from '../state'
import {type DeviceSignals} from '../types'

const german: DeviceSignals = {
  languageTags: ['de-DE'],
  regionCodes: ['DE'],
  timeZone: 'Europe/Berlin',
}

it('runs the five steps in order', () => {
  expect(STEPS).toEqual([
    'appLanguage',
    'newsLanguages',
    'topics',
    'places',
    'follows',
  ])
})

it('starts a new account empty except the app language', () => {
  const s = initialState('new', german)
  expect(s.step).toBe('appLanguage')
  expect(s.selection).toEqual({
    appLanguage: AppLanguage.de,
    newsLanguages: [],
    topics: [],
    places: [],
    follows: [],
  })
  expect(s.existingFollows).toEqual([])
  expect(s.completed).toBe(false)
})

it('starts a Mu Social account from its old picks and follows', () => {
  const s = initialState('social', german)
  expect(s.selection.topics).toEqual([
    'medtop:11000000',
    'medtop:13000000',
    'medtop:06000000',
  ])
  expect(s.selection.places).toEqual(['iso:DE', 'm49:150'])
  expect(s.existingFollows).toEqual(SOCIAL_PERSONA.existingFollows)
  expect(s.existingFollows).toHaveLength(6)
})

it('toggles picks in tap order', () => {
  let s = initialState('new', german)
  for (const code of ['medtop:15000000', 'medtop:11000000']) {
    s = reduce(s, {type: 'toggle', field: 'topics', value: code})
  }
  expect(s.selection.topics).toEqual(['medtop:15000000', 'medtop:11000000'])
  s = reduce(s, {type: 'toggle', field: 'topics', value: 'medtop:15000000'})
  expect(s.selection.topics).toEqual(['medtop:11000000'])
})

it('follows a whole group without duplicates', () => {
  let s = initialState('new', german)
  s = reduce(s, {type: 'toggle', field: 'follows', value: 'did:plc:fake-a'})
  s = reduce(s, {type: 'followAll', dids: ['did:plc:fake-a', 'did:plc:fake-b']})
  s = reduce(s, {type: 'followAll', dids: ['did:plc:fake-b']})
  expect(s.selection.follows).toEqual(['did:plc:fake-a', 'did:plc:fake-b'])
})

it('applies an accepted prompt and remembers it', () => {
  const prompt = {
    id: 'addTopic:medtop:06000000',
    kind: 'addTopic' as const,
    topic: 'medtop:06000000' as const,
    afterSectionId: 'top',
  }
  const s = reduce(initialState('new', german), {type: 'acceptPrompt', prompt})
  expect(s.selection.topics).toEqual(['medtop:06000000'])
  expect(s.acceptedPrompts).toEqual([prompt])
  const place = reduce(s, {
    type: 'acceptPrompt',
    prompt: {
      id: 'addPlace:iso:DE-BY',
      kind: 'addPlace',
      placeId: 'iso:DE-BY',
      afterSectionId: 'topic:medtop:11000000',
    },
  })
  expect(place.selection.places).toEqual(['iso:DE-BY'])
})

it('remembers dismissed prompts once', () => {
  let s = initialState('new', german)
  s = reduce(s, {type: 'dismissPrompt', id: 'follow:x'})
  s = reduce(s, {type: 'dismissPrompt', id: 'follow:x'})
  expect(s.dismissedPrompts).toEqual(['follow:x'])
})

it('moves between steps and completes', () => {
  let s = reduce(initialState('new', german), {type: 'goTo', step: 'places'})
  expect(s.step).toBe('places')
  s = reduce(s, {type: 'complete'})
  expect(s.completed).toBe(true)
})

it('resets everything back to the persona start', () => {
  let s = reduce(initialState('social', german), {
    type: 'goTo',
    step: 'follows',
  })
  s = reduce(s, {type: 'dismissPrompt', id: 'x'})
  s = reduce(s, {type: 'toggle', field: 'follows', value: 'did:plc:fake-a'})
  s = reduce(s, {type: 'complete'})
  s = reduce(s, {type: 'reset', persona: 'new', device: german})
  expect(s).toEqual(initialState('new', german))
})
