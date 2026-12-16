import {moderateProfile} from '@bsky/sdk/moderation'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {
  PROFILES_BATCH_SIZE,
  useProfilesBatchQueries,
} from '#/state/queries/profile'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient, useSession} from '#/state/session'
import {useDutchOutletsQuery} from '#/features/news/dutch/queries'
import {useExcludedPublications} from '#/features/newsPreferences/excluded'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {
  type Publisher,
  usePublisherRegistry,
} from '#/features/publishers/registry'
import {app} from '#/lexicons'
import {
  type Profile,
  usePublicationProfiles,
} from '../Publisher/components/covers'

/** Up to this many of the reader's follows are read, 100 at a time. */
const FOLLOW_PAGES_MAX = 30

/** The key of the follow record, which sorts by when the follow was made. */
function followKey(profile: {viewer?: {following?: string}}) {
  const uri = profile.viewer?.following
  return uri ? uri.slice(uri.lastIndexOf('/') + 1) : ''
}

/**
 * Newest follows first. Follow records are keyed by time (TIDs), so their
 * keys sort in the order the follows were made.
 */
export function newestFollowsFirst<T extends {viewer?: {following?: string}}>(
  items: readonly T[],
): T[] {
  return [...items].sort((x, y) => {
    const xKey = followKey(x)
    const yKey = followKey(y)
    return xKey < yKey ? 1 : xKey > yKey ? -1 : 0
  })
}

function isBlocked(profile: Profile) {
  return (
    !!profile.viewer?.blocking ||
    !!profile.viewer?.blockedBy ||
    !!profile.viewer?.blockingByList
  )
}

/**
 * The publications the reader follows on Bluesky, newest follows first, and
 * the ones they hid from their news. Read from the same profile batches as
 * Publications, so the two share a cache.
 *
 * The lists come from the profiles as loaded, not their shadows: a
 * publication unfollowed here keeps its card, now with Follow, so a slip is
 * one tap to undo. It leaves the list when the profiles are next read.
 */
export function useYourPublications() {
  const registry = usePublisherRegistry()
  const excluded = useExcludedPublications()
  const covers = usePublicationProfiles(
    registry.publishers,
    publisherProfileBatches(registry),
  )
  const visible = new Set(covers.visible.map(publisher => publisher.did))
  const followedProfiles = newestFollowsFirst(
    [...covers.profileByDid.values()].filter(
      profile =>
        !!profile.viewer?.following &&
        !isBlocked(profile) &&
        visible.has(profile.did),
    ),
  )
  const followed = followedProfiles.flatMap(profile => {
    const publisher = registry.findByDid(profile.did)
    return publisher ? [publisher] : []
  })
  const hidden: Publisher[] = registry.publishers.filter(publisher =>
    excluded.has(publisher.did),
  )
  return {
    ...covers,
    followed,
    hidden,
    /** True until the registry has settled and every profile is read. */
    isPending: registry.pending || covers.isPending,
  }
}

/**
 * Everyone the reader follows on Bluesky, newest first, read in pages of 100
 * up to FOLLOW_PAGES_MAX pages.
 */
function useAllFollowsQuery(did: string | undefined) {
  const client = useAppviewClient()
  return useQuery({
    queryKey: createQueryKey('youAllFollows', {did}),
    staleTime: STALE.MINUTES.ONE,
    enabled: !!did,
    async queryFn() {
      const follows: app.bsky.actor.defs.ProfileView[] = []
      let cursor: string | undefined
      for (let page = 0; page < FOLLOW_PAGES_MAX; page++) {
        const data = await client.call(app.bsky.graph.getFollows, {
          actor: did!,
          limit: 100,
          cursor,
        } as app.bsky.graph.getFollows.$Params)
        follows.push(...data.follows)
        cursor = data.cursor
        if (!cursor) break
      }
      return follows
    },
  })
}

/**
 * The journalists and desks the reader follows: accounts the news service
 * files under a publication (`sources.accounts`), other than publications'
 * own accounts, newest follows first, each with the publication it is under.
 * Their full profiles are read for the first `max`, or for all of them.
 */
export function useYourPeople({max}: {max?: number} = {}) {
  const {currentAccount} = useSession()
  const registry = usePublisherRegistry()
  const outlets = useDutchOutletsQuery()
  const follows = useAllFollowsQuery(currentAccount?.did)

  /* Account (DID or handle) to the publication it is under. */
  const outletOf = new Map<string, string>()
  for (const outlet of outlets.outlets ?? []) {
    for (const account of outlet.sources?.accounts ?? []) {
      const id = account.toLowerCase()
      if (id === outlet.did?.toLowerCase()) continue
      if (!outletOf.has(id)) outletOf.set(id, outlet.name)
    }
  }
  const people = newestFollowsFirst(
    (follows.data ?? []).filter(
      profile =>
        !registry.findByDid(profile.did) &&
        (outletOf.has(profile.did.toLowerCase()) ||
          outletOf.has(profile.handle.toLowerCase())),
    ),
  )
  const wanted = (max === undefined ? people : people.slice(0, max)).map(
    profile => profile.did,
  )
  const batches: string[][] = []
  for (let i = 0; i < wanted.length; i += PROFILES_BATCH_SIZE) {
    batches.push(wanted.slice(i, i + PROFILES_BATCH_SIZE))
  }
  const detailed = useProfilesBatchQueries({batches})
  const byDid = new Map(
    detailed.profiles.map(profile => [profile.did, profile]),
  )
  return {
    /** Full profiles, in follow order, for the people asked for. */
    people: wanted.flatMap(did => {
      const profile = byDid.get(did)
      return profile && !isBlocked(profile) ? [profile] : []
    }),
    /** The publication each person is under, by DID. */
    outletFor: (profile: Profile) =>
      outletOf.get(profile.did.toLowerCase()) ??
      outletOf.get(profile.handle.toLowerCase()),
    total: people.length,
    isPending:
      outlets.isLoading ||
      follows.isLoading ||
      (batches.length > 0 && detailed.isPending),
    isError: outlets.isError || follows.isError,
    refetch: () => {
      if (outlets.isError) void outlets.refetch()
      if (follows.isError) void follows.refetch()
      detailed.refetch()
    },
  }
}

/** Whether the reader's moderation settings blur this profile's pictures. */
export function picturesShown(
  profile: Profile | undefined,
  opts: Parameters<typeof moderateProfile>[1] | undefined,
): profile is Profile {
  return (
    !!profile && !!opts && !moderateProfile(profile, opts).ui('avatar').blur
  )
}
