import {ACCOUNTS} from '../data/accounts'
import {
  type FakeAccount,
  type MatchReason,
  type PlaceId,
  type Selection,
  type SuggestedAccount,
  type SuggestionGroup,
  type TopicCode,
} from '../types'
import {isWithin, parentMix} from './places'
import {
  effectiveNewsLanguages,
  effectivePlaces,
  effectiveTopics,
} from './selection'

const GROUP_SIZE = 6

function placeScore(accountPlace: PlaceId, chosen: readonly PlaceId[]) {
  if (chosen.includes(accountPlace)) return 3
  const near = chosen.some(
    place =>
      isWithin(accountPlace, place) ||
      parentMix(place).some(parent => parent.id === accountPlace),
  )
  return near ? 1 : 0
}

/**
 * Score an account against the reader's picks: +3 per shared topic, +3 per
 * chosen place it covers (+1 for a place inside one, or a parent of a chosen
 * city), +1 for sharing a language. A local voice weighs as much as a topic,
 * and outlets publishing in many languages gain nothing from it. Undefined when
 * it shares no language, or neither a topic nor a place.
 */
function score(
  account: FakeAccount,
  topics: readonly TopicCode[],
  places: readonly PlaceId[],
  languages: readonly string[],
) {
  const sharedLanguages = account.languages.filter(l => languages.includes(l))
  if (!sharedLanguages.length) return undefined
  const sharedTopics = topics.filter(t => account.topics.includes(t))
  const placeMatches = account.places
    .map(place => ({place, points: placeScore(place, places)}))
    .filter(match => match.points > 0)
  if (!sharedTopics.length && !placeMatches.length) return undefined
  const reasons: MatchReason[] = [
    ...sharedTopics.map(code => ({kind: 'topic' as const, code})),
    ...placeMatches.map(match => ({kind: 'place' as const, id: match.place})),
    ...sharedLanguages.map(code => ({kind: 'language' as const, code})),
  ]
  return {
    reasons,
    points:
      sharedTopics.length * 3 +
      placeMatches.reduce((sum, match) => sum + match.points, 0) +
      1,
    firstTopic: sharedTopics[0],
    firstPlace: places.find(place =>
      placeMatches.some(
        match =>
          match.place === place ||
          isWithin(match.place, place) ||
          parentMix(place).some(parent => parent.id === match.place),
      ),
    ),
  }
}

/**
 * Who to suggest following, grouped: one group per reader topic (in their
 * order), then one per place. Each account sits in its best group only. Within
 * a group, accounts not yet followed come first, by score.
 */
export function suggestFollows(
  s: Selection,
  existingFollows: readonly string[],
): {alreadyFollowing: FakeAccount[]; groups: SuggestionGroup[]} {
  const languages = effectiveNewsLanguages(s)
  const topics = effectiveTopics(s)
  const places = effectivePlaces(s)

  const buckets = new Map<string, SuggestionGroup>()
  for (const topic of topics) {
    buckets.set(`topic:${topic}`, {
      id: `topic:${topic}`,
      kind: 'topic',
      key: topic,
      accounts: [],
    })
  }
  for (const place of places) {
    buckets.set(`place:${place}`, {
      id: `place:${place}`,
      kind: 'place',
      key: place,
      accounts: [],
    })
  }

  for (const account of ACCOUNTS) {
    const result = score(account, topics, places, languages)
    if (!result) continue
    const groupId = result.firstTopic
      ? `topic:${result.firstTopic}`
      : `place:${result.firstPlace}`
    const suggestion: SuggestedAccount = {
      account,
      reasons: result.reasons,
      score: result.points,
      following: existingFollows.includes(account.did),
    }
    buckets.get(groupId)?.accounts.push(suggestion)
  }

  /* The cap is for new suggestions; accounts already followed always show. */
  const byScore = (x: SuggestedAccount, y: SuggestedAccount) =>
    y.score - x.score
  const groups = [...buckets.values()]
    .map(group => ({
      ...group,
      accounts: [
        ...group.accounts
          .filter(a => !a.following)
          .sort(byScore)
          .slice(0, GROUP_SIZE),
        ...group.accounts.filter(a => a.following).sort(byScore),
      ],
    }))
    .filter(group => group.accounts.length > 0)

  /* Existing follows are real, whatever their language, so all are counted. */
  const alreadyFollowing = ACCOUNTS.filter(account =>
    existingFollows.includes(account.did),
  )
  return {alreadyFollowing, groups}
}
