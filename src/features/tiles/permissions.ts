import {type Client} from '@atproto/lex'
import {type QueryClient} from '@tanstack/react-query'

import {VERIFICATION_DENYLIST_DIDS} from '#/lib/constants'
import {
  type MuVerification,
  muVerificationQueryOptions,
} from '#/state/queries/verification/useMuVerificationQuery'

/**
 * Whether a tile may run: its author (the account whose repo holds the
 * `ing.dasl.masl` record) has been verified by one of mu's trusted verifiers,
 * or is one of them. A tile is code, so the trust root is ours alone: Bluesky's
 * own verifications do not count here, and a denylisted account never does.
 *
 * Anyone may post, repost or quote a tile; the rule is about who made it.
 */
export function isTrustedTileAuthor(
  did: string,
  verification: MuVerification | undefined,
): boolean {
  if (VERIFICATION_DENYLIST_DIDS.has(did)) return false
  return (
    !!verification &&
    (verification.isVerifier || verification.verifications.length > 0)
  )
}

/**
 * Resolves the author's verification and answers `isTrustedTileAuthor`, and
 * throws when the verification cannot be read. For the lists of the Minis
 * tab, which must tell "not verified" from "nobody could be asked": the
 * first drops a tile from a list, the second is a list to try again.
 *
 * The answer may be the cached one, up to five minutes old, unless `fresh`,
 * which asks again whatever is cached. Either way the list of who may verify
 * is the app's shared one, which is reread once an hour.
 */
export async function fetchTileAuthorVerdict(
  queryClient: QueryClient,
  appviewClient: Client,
  did: string,
  {fresh = false}: {fresh?: boolean} = {},
): Promise<boolean> {
  const options = muVerificationQueryOptions(queryClient, appviewClient, did)
  const verification = await queryClient.fetchQuery(
    fresh ? {...options, staleTime: 0} : options,
  )
  return isTrustedTileAuthor(did, verification)
}

/**
 * Whether a tile by this author may run (`fetchTileAuthorVerdict`), for the
 * gates: an author whose verification cannot be read is not trusted.
 */
export async function fetchIsTrustedTileAuthor(
  queryClient: QueryClient,
  appviewClient: Client,
  did: string,
  {fresh = false}: {fresh?: boolean} = {},
): Promise<boolean> {
  try {
    return await fetchTileAuthorVerdict(queryClient, appviewClient, did, {
      fresh,
    })
  } catch {
    return false
  }
}

/** Thrown by the post pipeline when the tile being attached has an unverified author. */
export class UntrustedTileAuthorError extends Error {
  constructor() {
    super('Only minis published by verified accounts can be posted')
  }
}
