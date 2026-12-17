import {type Client} from '@atproto/lex'
import {type QueryClient} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {useProfileQuery} from '#/state/queries/profile'
import {useMuVerificationQuery} from '#/state/queries/verification/useMuVerificationQuery'
import {type app} from '#/lexicons'
import {parseSpaceTileUri, tileUriDid} from './detect'
import {fetchIsTrustedTileAuthor, isTrustedTileAuthor} from './permissions'
import {type TileRef} from './record'

/**
 * The account a tile belongs to: the DID its at-URI names the repo by.
 * Undefined for a URI that names it by handle: such a tile has no author as
 * far as mu is concerned, so it is never trusted (see `tileUriDid`). Every
 * pointer mu acts on is by DID: the ones in posts (`record.ts`), in install
 * records (`installs.ts`), and the ones `fetchTileRecord` hands back.
 *
 * A tile in a space has an author too: the account whose repo in the space
 * holds it, which its address names by DID and never by handle. The space
 * is whoever's it is; whether the tile may run is still asked of its author.
 */
export function tileAuthorDid(tile: TileRef | string): string | undefined {
  const uri = typeof tile === 'string' ? tile : tile.uri
  return tileUriDid(uri) ?? parseSpaceTileUri(uri)?.repo
}

/**
 * Whether a tile may run, resolved outside a render: the gate the embeds
 * apply before loading anything, and the post pipeline before attaching.
 * Nothing is resolved here: the verdict is on the DID in the pointer, the
 * same DID the tile is then loaded by, so there is no second lookup that
 * could be told something else. A pointer by handle is not trusted.
 *
 * `fresh` asks for the author's verification anew rather than taking an
 * answer up to five minutes old: what a play does, so that an author whose
 * verification was withdrawn stops playing at once.
 */
export async function fetchIsTrustedTile(
  queryClient: QueryClient,
  appviewClient: Client,
  tile: TileRef | string,
  {fresh = false}: {fresh?: boolean} = {},
): Promise<boolean> {
  const did = tileAuthorDid(tile)
  if (!did) return false
  return fetchIsTrustedTileAuthor(queryClient, appviewClient, did, {fresh})
}

export type TileAuthor = {
  profile: app.bsky.actor.defs.ProfileViewDetailed
  /**
   * Verified by one of our trusted verifiers, or one of them. Undefined while
   * that is still being looked up, so the card never claims more than it
   * knows either way; false once the lookup has failed.
   */
  trusted: boolean | undefined
}

/**
 * The tile's author for the card footer, with the verdict on whether the tile
 * may run. Undefined until the profile has loaded. The embeds do not act on
 * `trusted`: they ask `fetchIsTrustedTile` when the tile is opened.
 */
export function useTileAuthor(tile: TileRef | string): TileAuthor | undefined {
  const did = tileAuthorDid(tile)
  const {data: profile} = useProfileQuery({
    did,
    staleTime: STALE.MINUTES.FIVE,
  })
  const verification = useMuVerificationQuery({did: profile?.did})
  if (!profile) return undefined
  let trusted: boolean | undefined
  if (verification.data) {
    trusted = isTrustedTileAuthor(profile.did, verification.data)
  } else if (verification.isError) {
    trusted = false
  }
  return {profile, trusted}
}
