import {moderateProfile} from '@bsky/sdk/moderation'

import {publisherProfileBatches} from '#/features/publishers/profiles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {
  type Profile,
  usePublicationProfiles,
} from '../Publisher/components/covers'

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
 * The publications the reader follows on Bluesky, newest follows first.
 * Read from the same profile batches as Publications, so the two share a
 * cache.
 *
 * The lists come from the profiles as loaded, not their shadows: a
 * publication unfollowed here keeps its card, now with Follow, so a slip is
 * one tap to undo. It leaves the list when the profiles are next read.
 */
export function useYourPublications() {
  const registry = usePublisherRegistry()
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
  return {
    ...covers,
    followed,
    /** True until the registry has settled and every profile is read. */
    isPending: registry.pending || covers.isPending,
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
