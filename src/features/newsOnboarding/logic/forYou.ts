import {STORIES} from '../data/stories'
import {ADJACENT_TOPICS} from '../data/topics'
import {
  type FakeStory,
  type ForYouSection,
  type InlinePrompt,
  type PlaceId,
  type Selection,
} from '../types'
import {suggestFollows} from './follows'
import {isWithin, parentMix, placeById} from './places'
import {
  effectiveNewsLanguages,
  effectivePlaces,
  effectiveTopics,
} from './selection'
import {storiesFor} from './stories'

const TOP = 7
const SECTION = 4
const LATEST = 12

/** The selection as it was before any prompts were accepted. */
function withoutAccepted(s: Selection, accepted: readonly InlinePrompt[]) {
  const topics = new Set<string>()
  const places = new Set<string>()
  const follows = new Set<string>()
  for (const prompt of accepted) {
    if (prompt.kind === 'addTopic') topics.add(prompt.topic)
    else if (prompt.kind === 'addPlace') places.add(prompt.placeId)
    else follows.add(prompt.did)
  }
  return {
    ...s,
    topics: s.topics.filter(x => !topics.has(x)),
    places: s.places.filter(x => !places.has(x)),
    follows: s.follows.filter(x => !follows.has(x)),
  }
}

function inPlace(story: FakeStory, place: PlaceId) {
  return (
    isWithin(story.placeId, place) ||
    parentMix(place).some(parent => parent.id === story.placeId)
  )
}

/**
 * The personalised “For you” page: Top stories, a section per topic and place,
 * accounts they follow, then Latest. Each story appears once. A section for an
 * accepted prompt goes straight after the section the prompt sat under, so
 * everything above it stays exactly as the reader saw it.
 */
export function buildForYouSections(
  s: Selection,
  existingFollows: readonly string[],
  accepted: readonly InlinePrompt[],
): ForYouSection[] {
  const base = withoutAccepted(s, accepted)
  const followed = [...base.follows, ...existingFollows]
  const basePool = storiesFor({...base, follows: followed}).stories
  const fullPool = storiesFor({
    ...s,
    follows: [...s.follows, ...existingFollows],
  }).stories
  const used = new Set<string>()
  const sections: ForYouSection[] = []

  const take = (stories: FakeStory[], n: number) => {
    const picked = stories.filter(x => !used.has(x.id)).slice(0, n)
    for (const x of picked) used.add(x.id)
    return picked
  }

  const seenIds = new Set<string>()
  const push = (section: ForYouSection) => {
    if (seenIds.has(section.id)) return
    seenIds.add(section.id)
    sections.push(section)
  }

  const add = (section: ForYouSection) => {
    push(section)
    for (const prompt of accepted) {
      if (prompt.afterSectionId !== section.id) continue
      if (prompt.kind === 'addTopic') {
        push({
          id: `topic:${prompt.topic}`,
          kind: 'topic',
          key: prompt.topic,
          stories: take(
            fullPool.filter(x => x.topic === prompt.topic),
            SECTION,
          ),
        })
      } else if (prompt.kind === 'addPlace') {
        push({
          id: `place:${prompt.placeId}`,
          kind: 'place',
          key: prompt.placeId,
          stories: take(
            fullPool.filter(x => inPlace(x, prompt.placeId)),
            SECTION,
          ),
        })
      } else {
        push({
          id: `followed:${prompt.did}`,
          kind: 'follows',
          key: prompt.did,
          stories: take(
            fullPool.filter(x => x.authorDid === prompt.did),
            SECTION,
          ),
        })
      }
    }
  }

  add({id: 'top', kind: 'top', stories: take(basePool, TOP)})
  for (const topic of effectiveTopics(base)) {
    add({
      id: `topic:${topic}`,
      kind: 'topic',
      key: topic,
      stories: take(
        basePool.filter(x => x.topic === topic),
        SECTION,
      ),
    })
  }
  for (const place of effectivePlaces(base)) {
    add({
      id: `place:${place}`,
      kind: 'place',
      key: place,
      stories: take(
        basePool.filter(x => inPlace(x, place)),
        SECTION,
      ),
    })
  }
  if (followed.length) {
    add({
      id: 'follows',
      kind: 'follows',
      stories: take(
        basePool.filter(x => followed.includes(x.authorDid)),
        SECTION,
      ),
    })
  }
  add({
    id: 'latest',
    kind: 'latest',
    stories: take(
      [...basePool].sort((x, y) => y.createdAt.localeCompare(x.createdAt)),
      LATEST,
    ),
  })

  /* Empty sections go, but the ones an accepted prompt created stay. */
  return sections.filter(
    section =>
      section.stories.length > 0 ||
      accepted.some(p => p.afterSectionId && section.id.endsWith(promptKey(p))),
  )
}

function promptKey(prompt: InlinePrompt) {
  return prompt.kind === 'addTopic'
    ? prompt.topic
    : prompt.kind === 'addPlace'
      ? prompt.placeId
      : prompt.did
}

/**
 * Up to three prompts between sections: a topic next to their first one
 * (after Top stories), the region of their first city (after the second
 * section) and the best account they don't follow yet (before Latest).
 * Each kind is offered once: after it is accepted or dismissed, that kind
 * stops asking.
 */
export function selectPrompts(
  s: Selection,
  sections: readonly ForYouSection[],
  existingFollows: readonly string[],
  dismissed: readonly string[],
  accepted: readonly InlinePrompt[],
): InlinePrompt[] {
  const gone = new Set([...dismissed, ...accepted.map(p => p.id)])
  /* One of each kind per session: once answered, that kind stops asking. */
  const answered = new Set([
    ...dismissed.map(id => id.split(':')[0]),
    ...accepted.map(p => p.kind),
  ])
  const prompts: InlinePrompt[] = []

  const firstTopic = effectiveTopics(s)[0]
  /* Defaults already have a section, so offer only what the page lacks. */
  const onPage = effectiveTopics(s)
  const topic = (ADJACENT_TOPICS[firstTopic] ?? []).find(
    code => !onPage.includes(code) && !gone.has(`addTopic:${code}`),
  )
  if (
    topic &&
    !answered.has('addTopic') &&
    sections.some(x => x.id === 'top')
  ) {
    prompts.push({
      id: `addTopic:${topic}`,
      kind: 'addTopic',
      topic,
      afterSectionId: 'top',
    })
  }

  const city = s.places.map(placeById).find(p => p?.kind === 'city')
  const region = city
    ? parentMix(city.id).find(p => p.kind === 'region')
    : undefined
  if (
    region &&
    !answered.has('addPlace') &&
    !s.places.includes(region.id) &&
    !gone.has(`addPlace:${region.id}`) &&
    sections[1]
  ) {
    prompts.push({
      id: `addPlace:${region.id}`,
      kind: 'addPlace',
      placeId: region.id,
      afterSectionId: sections[1].id,
    })
  }

  const latest = sections.findIndex(x => x.id === 'latest')
  const best = suggestFollows(s, existingFollows)
    .groups.flatMap(group => group.accounts)
    .filter(
      x =>
        !x.following &&
        !s.follows.includes(x.account.did) &&
        !gone.has(`follow:${x.account.did}`),
    )
    .sort((x, y) => y.score - x.score)[0]
  if (best && !answered.has('follow') && latest > 0) {
    prompts.push({
      id: `follow:${best.account.did}`,
      kind: 'follow',
      did: best.account.did,
      afterSectionId: sections[latest - 1].id,
    })
  }
  return prompts
}

/** How many stories a prompt shows of what it offers. */
const PROMPT_SAMPLES = 3

/**
 * A taste of what a prompt offers: the best stories of the topic, from the
 * place (or anywhere inside it), or by the account, in the reader's
 * languages where there are any.
 */
export function promptSamples(prompt: InlinePrompt, s: Selection): FakeStory[] {
  const languages = effectiveNewsLanguages(s)
  const matches = STORIES.filter(story =>
    prompt.kind === 'addTopic'
      ? story.topic === prompt.topic
      : prompt.kind === 'addPlace'
        ? isWithin(story.placeId, prompt.placeId)
        : story.authorDid === prompt.did,
  )
  const own = matches.filter(story => languages.includes(story.language))
  return [...(own.length ? own : matches)]
    .sort((x, y) => y.score - x.score)
    .slice(0, PROMPT_SAMPLES)
}
