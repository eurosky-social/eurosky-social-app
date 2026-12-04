import {isInvalidHandle} from '#/lib/strings/handles'
import {getNewsroomPublisherByDid} from '#/features/frontpages/legacy/publishers'
import {useDutchOutletQuery} from '#/features/news/dutch/queries'
import {getPublisherByDid} from '#/features/news/publishers'
import {NEWS_V2_ENABLED} from '#/features/newsFeed/config'
import {frontpagePath} from './frontpages'
import {findPublicationPreview} from './preview'

/**
 * With the news hub, a frontpage is one of the aggregator's outlets, looked
 * up by the account's DID alone rather than in the whole list, and addressed
 * by its slug. A publisher registered in the app is addressed by its handle
 * (or DID, without a valid one) until then, or where the aggregator cannot be
 * asked, e.g. signed out. Any other account runs none.
 */
function useAggregatorFrontpagePath(profile: {
  did: string
  handle: string
}): string | undefined {
  const preview = findPublicationPreview(profile.did)
  const {outlet} = useDutchOutletQuery({ref: preview ? undefined : profile.did})
  const frontpage =
    preview ??
    outlet ??
    (getPublisherByDid(profile.did)
      ? {slug: isInvalidHandle(profile.handle) ? profile.did : profile.handle}
      : undefined)
  return frontpage ? frontpagePath(frontpage) : undefined
}

/** Without it, a frontpage is one of the publishers registered in the app. */
function useRegisteredFrontpagePath({did}: {did: string}): string | undefined {
  return getNewsroomPublisherByDid(did) ? `/frontpage/${did}` : undefined
}

/**
 * The path of the frontpage an account runs, if it runs one: the
 * aggregator's outlets and registered publishers with the news hub, registered
 * publishers alone without it. Picked once per build, so a build without the
 * news hub never asks the aggregator.
 */
export const useProfileFrontpagePath = NEWS_V2_ENABLED
  ? useAggregatorFrontpagePath
  : useRegisteredFrontpagePath
