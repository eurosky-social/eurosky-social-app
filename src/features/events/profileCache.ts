import {type InfiniteData, type QueryClient} from '@tanstack/react-query'

import {type app} from '#/lexicons'

type ProfileView = app.bsky.actor.defs.ProfileViewDetailed

/*
 * Kept apart from `queries.ts` so the profile shadow cache can import it
 * without pulling in the rest of the feature.
 */

export const eventRsvpsQueryKeyRoot = 'eventRsvps'
export const eventsDiscoverQueryKeyRoot = 'eventsDiscover'

/**
 * Every cached copy of `did`'s profile in the RSVP lists and the hosts of the
 * discover list, so profile shadows (following, blocking or muting someone)
 * apply to them.
 */
export function* findAllProfilesInQueryData(
  queryClient: QueryClient,
  did: string,
): Generator<ProfileView, void> {
  for (const [_key, data] of queryClient.getQueriesData<
    InfiniteData<{profiles: ProfileView[]}>
  >({queryKey: [eventRsvpsQueryKeyRoot]})) {
    for (const page of data?.pages ?? []) {
      for (const profile of page.profiles) {
        if (profile.did === did) yield profile
      }
    }
  }
  for (const [_key, data] of queryClient.getQueriesData<
    InfiniteData<{hosts: ProfileView[]}>
  >({queryKey: [eventsDiscoverQueryKeyRoot]})) {
    for (const page of data?.pages ?? []) {
      for (const host of page.hosts) {
        if (host.did === did) yield host
      }
    }
  }
}
