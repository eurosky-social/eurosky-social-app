import {QueryClient} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react-native'

import {type app} from '#/lexicons'
import {
  eventRsvpsQueryKeyRoot,
  eventsDiscoverQueryKeyRoot,
  findAllProfilesInQueryData,
} from '../profileCache'

/*
 * profile-shadow imports the finder of every query that holds profiles, and
 * through them much of the app. Stub all of them but ours.
 */
const OTHER_FINDERS = [
  '#/state/queries/activity-subscriptions',
  '#/state/queries/actor-search',
  '#/state/queries/explore-feed-previews',
  '#/state/queries/find-contacts',
  '#/state/queries/known-followers',
  '#/state/queries/list-members',
  '#/state/queries/messages/conversation',
  '#/state/queries/messages/list-conversation-requests',
  '#/state/queries/messages/list-conversations',
  '#/state/queries/messages/list-convo-members',
  '#/state/queries/my-blocked-accounts',
  '#/state/queries/my-muted-accounts',
  '#/state/queries/notifications/grouped',
  '#/state/queries/post-feed',
  '#/state/queries/post-liked-by',
  '#/state/queries/post-quotes',
  '#/state/queries/post-reposted-by',
  '#/state/queries/profile',
  '#/state/queries/profile-followers',
  '#/state/queries/profile-follows',
  '#/state/queries/suggested-follows',
  '#/state/queries/trending/useGetSuggestedOnboardingUsersQuery',
  '#/state/queries/trending/useGetSuggestedUsersForDiscoverQuery',
  '#/state/queries/trending/useGetSuggestedUsersForExploreQuery',
  '#/state/queries/trending/useGetSuggestedUsersForSeeMoreQuery',
  '#/state/queries/usePostThread/queryCache',
  '#/screens/Atmosphere/ActivityList/useActivityListQuery',
  '#/screens/Atmosphere/ActivityTab/useActivityTimelineQuery',
  '#/screens/Atmosphere/data/useAtmosphereExploreQuery',
  '#/screens/Atmosphere/DiscoverTab/useAtmosphereRecommendedActivityQuery',
]
for (const path of OTHER_FINDERS) {
  jest.doMock(path, () => ({
    *findAllProfilesInQueryData() {},
  }))
}
const {useApplyProfileShadow, updateProfileShadow} =
  require('#/state/cache/profile-shadow') as typeof import('#/state/cache/profile-shadow')

type Profile = app.bsky.actor.defs.ProfileViewDetailed

const ALICE: Profile = {did: 'did:plc:alice', handle: 'alice.test'}
const BOB: Profile = {did: 'did:plc:bob', handle: 'bob.test'}

function setup() {
  const queryClient = new QueryClient()
  const attendee = {...ALICE}
  const host = {...ALICE}
  queryClient.setQueryData([eventRsvpsQueryKeyRoot, {uri: 'x'}], {
    pages: [{profiles: [BOB, attendee]}],
    pageParams: [undefined],
  })
  queryClient.setQueryData([eventsDiscoverQueryKeyRoot, {sort: 'soonest'}], {
    pages: [{records: [], hosts: [host]}],
    pageParams: [undefined],
  })
  return {queryClient, attendee, host}
}

describe('findAllProfilesInQueryData', () => {
  it('finds the profile in RSVP lists and among discover hosts', () => {
    const {queryClient, attendee, host} = setup()
    expect([...findAllProfilesInQueryData(queryClient, ALICE.did)]).toEqual([
      attendee,
      host,
    ])
    expect([...findAllProfilesInQueryData(queryClient, 'did:plc:x')]).toEqual(
      [],
    )
  })

  it('is registered with the profile shadow cache', () => {
    const {queryClient, attendee, host} = setup()
    const {result} = renderHook(() => useApplyProfileShadow())
    const followingUri = 'at://did:plc:me/app.bsky.graph.follow/1'
    const blockingUri = 'at://did:plc:me/app.bsky.graph.block/1'

    act(() => {
      updateProfileShadow(queryClient, ALICE.did, {followingUri, blockingUri})
    })

    // The shadow is stored against the cached objects themselves.
    for (const profile of [attendee, host]) {
      expect(result.current(profile).viewer).toMatchObject({
        following: followingUri,
        blocking: blockingUri,
      })
    }
    expect(result.current(BOB).viewer?.following).toBeUndefined()
  })
})
