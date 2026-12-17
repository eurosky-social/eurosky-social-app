import {useMemo} from 'react'

import {useMaybePdsClient, useSession} from '#/state/session'
import {IS_WEB} from '#/env'

/**
 * Tiles in spaces.
 *
 * A tile can be published in an AT space, where only those the space lets
 * in can read it (see the README, "Tiles in spaces"). Its record and its
 * blobs are served by its author's PDS to a request that carries the
 * viewer's credential for the space, and to no other: nothing of it is
 * public. `@dasl/tile-loader` gets the credential and makes the requests
 * (`mothership.web.ts`); what is here is who the viewer is, for it, and what
 * to say when they are not let in.
 */

/**
 * Whether this build can run a tile that is in a space. The web can. iOS and
 * Android run a tile in a WebView on a hosted page (`@dasl/tile-host`),
 * which has no way to be given the viewer's credentials yet.
 */
export const SPACE_TILES_SUPPORTED: boolean = IS_WEB

/**
 * A signed-in session, as far as the loader needs one: something that makes
 * a request to the account's own PDS as the account (`SpaceSession` of
 * `@dasl/tile-loader/space`). `path` is `/xrpc/…` with its query.
 */
export type TileViewerSession = {
  did?: string
  fetchHandler(path: string, init?: RequestInit): Promise<Response>
}

/**
 * Who is looking, as far as being let into a space goes.
 *
 * - `oauth`: signed in through the account's own sign-in page. The session
 *   can ask for a credential for a space, if it was granted the scope to
 *   (`space:ing.dasl.tiles?…`, which sign-in asks for when `oauth.scope` in
 *   `brand.json` has it; a session that was never asked has no such grant,
 *   and is refused like anyone who is not in the space).
 * - `app-password`: signed in with a password or an app password. Such a
 *   session is granted nothing in spaces, so it is not asked: the viewer is
 *   let in where anyone is.
 * - `signed-out`: nobody. Let in where anyone is.
 */
export type TileViewer =
  | {kind: 'oauth'; session: TileViewerSession}
  | {kind: 'app-password'}
  | {kind: 'signed-out'}

const SIGNED_OUT: TileViewer = {kind: 'signed-out'}
const APP_PASSWORD: TileViewer = {kind: 'app-password'}

/**
 * The viewer for the account that is signed in. It is the same object for
 * as long as the session is the same one, and another when another account
 * signs in: a credential for a space is its viewer's, and is kept by viewer.
 */
export function useTileViewer(): TileViewer {
  const {currentAccount} = useSession()
  const pdsClient = useMaybePdsClient()
  const isOauth = currentAccount?.isOauthSession === true
  return useMemo<TileViewer>(() => {
    if (!pdsClient) return SIGNED_OUT
    if (!isOauth) return APP_PASSWORD
    const {agent} = pdsClient
    return {
      kind: 'oauth',
      session: {
        get did() {
          return agent.did
        },
        // The loader asks by path (`/xrpc/…`), which is what an agent takes.
        fetchHandler: (path, init) =>
          agent.fetchHandler(path as `/${string}`, init ?? {}),
      },
    }
  }, [pdsClient, isOauth])
}

/**
 * Whether a tile could not be loaded because the viewer is not let into the
 * space it is in: the loader's `forbidden` (`TileLoadError`). It is read off
 * the error's `code` rather than its class, so that code which never loads
 * the loader (the native build) can ask too.
 *
 * A space's host does not tell someone it does not let in whether the space
 * exists, so a space that never was is `forbidden` as well.
 */
export function isTileForbidden(error: unknown): boolean {
  return (
    !!error &&
    typeof error === 'object' &&
    (error as {code?: unknown}).code === 'forbidden'
  )
}
