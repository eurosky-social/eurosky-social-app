import {AppLanguage} from '#/locale/languages'
import {
  buildForYouSections,
  promptSamples,
  selectPrompts,
} from '../logic/forYou'
import {type InlinePrompt, type Selection} from '../types'

const reader: Selection = {
  appLanguage: AppLanguage.en,
  newsLanguages: ['de', 'en'],
  topics: ['medtop:11000000', 'medtop:04000000', 'medtop:14000000'],
  places: ['geonames:2867714'],
  follows: [],
}

const empty: Selection = {
  appLanguage: AppLanguage.en,
  newsLanguages: [],
  topics: [],
  places: [],
  follows: [],
}

describe('buildForYouSections', () => {
  it('orders Top, topics in tap order, places, then Latest', () => {
    const ids = buildForYouSections(reader, [], []).map(s => s.id)
    expect(ids[0]).toBe('top')
    expect(ids.at(-1)).toBe('latest')
    const topics = ids.filter(id => id.startsWith('topic:'))
    expect(topics).toEqual([
      'topic:medtop:11000000',
      'topic:medtop:04000000',
      'topic:medtop:14000000',
    ])
    expect(ids.indexOf('place:geonames:2867714')).toBeGreaterThan(
      ids.indexOf('topic:medtop:14000000'),
    )
    expect(ids).not.toContain('follows')
  })

  it('shows each story once', () => {
    const all = buildForYouSections(reader, [], []).flatMap(s =>
      s.stories.map(x => x.id),
    )
    expect(new Set(all).size).toBe(all.length)
  })

  it('adds a section for accounts already followed', () => {
    const ids = buildForYouSections(
      reader,
      ['did:plc:fake-pub-der-spiegel'],
      [],
    ).map(s => s.id)
    expect(ids.indexOf('follows')).toBe(ids.length - 2)
  })

  it('still has Top stories and Latest with nothing picked', () => {
    const ids = buildForYouSections(empty, [], []).map(s => s.id)
    expect(ids[0]).toBe('top')
    expect(ids).toContain('latest')
  })
})

describe('inline prompts', () => {
  it('offers a neighbouring topic, the city’s region and an account', () => {
    const sections = buildForYouSections(reader, [], [])
    const prompts = selectPrompts(reader, sections, [], [], [])
    expect(prompts.map(p => p.kind)).toEqual(['addTopic', 'addPlace', 'follow'])
    expect(prompts[0]).toMatchObject({
      id: 'addTopic:medtop:16000000',
      topic: 'medtop:16000000',
      afterSectionId: 'top',
    })
    expect(prompts[1]).toMatchObject({
      placeId: 'iso:DE-BY',
      afterSectionId: sections[1].id,
    })
    const beforeLatest = sections[sections.length - 2].id
    expect(prompts[2].afterSectionId).toBe(beforeLatest)
  })

  it('offers no region when no city is picked', () => {
    const s = {...reader, places: ['iso:DE']}
    const prompts = selectPrompts(s, buildForYouSections(s, [], []), [], [], [])
    expect(prompts.some(p => p.kind === 'addPlace')).toBe(false)
  })

  it('never brings back a dismissed prompt', () => {
    const sections = buildForYouSections(reader, [], [])
    const prompts = selectPrompts(
      reader,
      sections,
      [],
      ['addTopic:medtop:16000000'],
      [],
    )
    expect(prompts.some(p => p.id === 'addTopic:medtop:16000000')).toBe(false)
  })

  it('inserts an accepted topic right after Top stories without touching it', () => {
    const before = buildForYouSections(reader, [], [])
    const prompt = selectPrompts(reader, before, [], [], [])[0] as Extract<
      InlinePrompt,
      {kind: 'addTopic'}
    >
    const accepted = {...reader, topics: [...reader.topics, prompt.topic]}
    const after = buildForYouSections(accepted, [], [prompt])
    expect(after[0]).toEqual(before[0])
    expect(after[1]).toMatchObject({
      id: 'topic:medtop:16000000',
      kind: 'topic',
    })
    expect(after[1].stories.length).toBeGreaterThan(0)
    expect(
      selectPrompts(accepted, after, [], [], [prompt]).some(
        p => p.id === prompt.id,
      ),
    ).toBe(false)
  })

  it('offers each kind of prompt once, accepted or dismissed', () => {
    /* Politics has two neighbours free here, so a second could be offered. */
    const social: Selection = {
      ...reader,
      topics: ['medtop:11000000', 'medtop:13000000', 'medtop:06000000'],
    }
    const before = buildForYouSections(social, [], [])
    const [topicPrompt] = selectPrompts(social, before, [], [], [])
    expect(topicPrompt.kind).toBe('addTopic')
    const accepted = {
      ...social,
      topics: [
        ...reader.topics,
        (topicPrompt as {topic: string}).topic as `medtop:${string}`,
      ],
    }
    const after = buildForYouSections(accepted, [], [topicPrompt])
    expect(
      selectPrompts(accepted, after, [], [], [topicPrompt]).some(
        p => p.kind === 'addTopic',
      ),
    ).toBe(false)
    expect(
      selectPrompts(social, before, [], [topicPrompt.id], []).some(
        p => p.kind === 'addTopic',
      ),
    ).toBe(false)
  })
})

describe('prompt samples', () => {
  it('shows three stories of the offered topic, place or account', () => {
    const topic = promptSamples(
      {
        id: 'addTopic:x',
        kind: 'addTopic',
        topic: 'medtop:06000000',
        afterSectionId: 'top',
      },
      reader,
    )
    expect(topic).toHaveLength(3)
    for (const s of topic) expect(s.topic).toBe('medtop:06000000')

    const place = promptSamples(
      {
        id: 'addPlace:x',
        kind: 'addPlace',
        placeId: 'iso:DE-BY',
        afterSectionId: 'top',
      },
      reader,
    )
    expect(place.length).toBeGreaterThan(0)
    for (const s of place)
      expect(['iso:DE-BY', 'geonames:2867714', 'geonames:2861650']).toContain(
        s.placeId,
      )

    const account = promptSamples(
      {
        id: 'follow:x',
        kind: 'follow',
        did: 'did:plc:fake-lena-hartwig',
        afterSectionId: 'top',
      },
      reader,
    )
    expect(account.length).toBeGreaterThan(0)
    for (const s of account)
      expect(s.authorDid).toBe('did:plc:fake-lena-hartwig')
  })
})

describe('prompts against default topics', () => {
  it('never offers a topic the page already shows as a default', () => {
    const sections = buildForYouSections(empty, [], [])
    const shown = sections.filter(s => s.kind === 'topic').map(s => s.key)
    for (const prompt of selectPrompts(empty, sections, [], [], [])) {
      if (prompt.kind === 'addTopic') expect(shown).not.toContain(prompt.topic)
    }
  })

  it('keeps section ids unique after accepting a prompt', () => {
    const before = buildForYouSections(empty, [], [])
    const accepted = selectPrompts(empty, before, [], [], [])
    let s = empty
    for (const p of accepted) {
      if (p.kind === 'addTopic') s = {...s, topics: [...s.topics, p.topic]}
      if (p.kind === 'addPlace') s = {...s, places: [...s.places, p.placeId]}
      if (p.kind === 'follow') s = {...s, follows: [...s.follows, p.did]}
    }
    const ids = buildForYouSections(s, [], accepted).map(x => x.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
