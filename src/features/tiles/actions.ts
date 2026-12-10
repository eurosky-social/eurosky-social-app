import {useCallback} from 'react'
import {useLingui} from '@lingui/react/macro'
import {useQueryClient} from '@tanstack/react-query'

import {useComposeIntent} from '#/lib/hooks/useIntentHandler'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {shareUrl} from '#/lib/sharing'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {logger} from '#/logger'
import {useAppviewClient, useRequireAuth} from '#/state/session'
import {useGlobalDialogsControlContext} from '#/components/dialogs/Context'
import * as Toast from '#/components/Toast'
import {fetchIsTrustedTile} from './author'
import {TILES_AVAILABLE} from './availability'
import {parseTileUri} from './detect'
import {UntrustedTileInstallError, useTileInstall} from './installs'
import {composeIntentFromLink, makeTileAppLink} from './links'
import {fetchTilesPaused} from './policy'
import {type TileRef} from './record'

/**
 * Installing and uninstalling a tile from a button: `useTileInstall` with the
 * sign-in prompt and the toasts every such button shares (the one on a tile
 * post, the ones on the Apps screen and on a tile's own page).
 *
 * An install is a record in the account's own repo, which anyone can read,
 * so the toast that confirms one says so; the Apps screen says it too.
 */
export function useTileInstallToggle(tile: TileRef | string | undefined) {
  const {t: l} = useLingui()
  const requireAuth = useRequireAuth()
  const {uri, installed, pending, install, uninstall} = useTileInstall(tile)

  const onInstall = useCallback(async () => {
    try {
      await install()
      Toast.show(
        l`Installed. You'll find it under Minis. The minis you install are public, like your follows.`,
        {type: 'success'},
      )
    } catch (e) {
      if (e instanceof UntrustedTileInstallError) {
        Toast.show(
          l`This mini can't be installed: its author isn't verified.`,
          {type: 'warning'},
        )
        return
      }
      logger.warn('tiles: could not install tile', {safeMessage: e, uri})
      Toast.show(l`Could not install this mini.`, {type: 'error'})
    }
  }, [install, l, uri])

  const onUninstall = useCallback(async () => {
    try {
      await uninstall()
      Toast.show(l`Uninstalled.`)
    } catch (e) {
      logger.warn('tiles: could not uninstall tile', {safeMessage: e, uri})
      Toast.show(l`Could not uninstall this mini.`, {type: 'error'})
    }
  }, [uninstall, l, uri])

  /** Installs, or uninstalls when already installed; asks to sign in first. */
  const toggle = useCallback(() => {
    requireAuth(() => {
      if (pending || installed === undefined) return
      void (installed ? onUninstall() : onInstall())
    })
  }, [requireAuth, pending, installed, onInstall, onUninstall])

  return {
    uri,
    installed,
    pending,
    install: onInstall,
    uninstall: onUninstall,
    toggle,
  }
}

/**
 * Opens the composer on a new post with a tile attached as its card, the way
 * pasting the tile's address does. The same checks apply as when attaching
 * by hand (`attach.ts`): none while tiles are paused, and none by an
 * unverified author, since neither would play.
 */
export function usePostTile(): (uri: string) => Promise<void> {
  const {t: l} = useLingui()
  const queryClient = useQueryClient()
  const appviewClient = useAppviewClient()
  const requireAuth = useRequireAuth()
  const {openComposer} = useOpenComposer()
  return useCallback(
    async (uri: string) => {
      if (!TILES_AVAILABLE) return
      if (await fetchTilesPaused(queryClient)) {
        Toast.show(l`Minis are paused right now, so one can't be posted.`, {
          type: 'error',
        })
        return
      }
      if (!(await fetchIsTrustedTile(queryClient, appviewClient, uri))) {
        Toast.show(
          l`Only minis published by verified accounts can be posted.`,
          {type: 'error'},
        )
        return
      }
      requireAuth(() => openComposer({externalUri: uri, logContext: 'Other'}))
    },
    [l, queryClient, appviewClient, requireAuth, openComposer],
  )
}

/**
 * The address to hand someone so that they can play a tile: its own page
 * on the web (`/<author>/app/<rkey>`), which runs it for anyone, signed in
 * or not. The author is named by handle when one is known, as a link that
 * reads well, and by DID otherwise. Undefined for what is not a tile.
 */
export function tileShareUrl(uri: string, handle?: string): string | undefined {
  const parsed = parseTileUri(uri)
  if (!parsed) return undefined
  return toShareUrl(makeTileAppLink({did: parsed.repo, handle}, parsed.rkey))
}

/**
 * Shares the link to a tile's own page: copied to the clipboard on the web,
 * with a toast to say so, and handed to the share sheet on a phone.
 */
export function shareTile(uri: string, handle?: string) {
  const url = tileShareUrl(uri, handle)
  if (url) void shareUrl(url)
}

/**
 * Answers a tile's request to open a link (https://dasl.ing/tp-link.html),
 * one the user tapped for: the caller drops any other.
 *
 * The tile chose the address, so the user sees it first, in the dialog mu
 * shows for any link it does not vouch for, and opens it from there. A link
 * to our own compose intent is the exception: it opens the composer here,
 * which shows everything the tile asked for before anything is posted. Sent
 * to a browser, as any other link is, it reaches the website, where the
 * person may not be signed in (always so from the apps' in-app browser) and
 * the intent is then dropped without a word.
 */
export function useOpenTileLink(): (href: string) => void {
  const {linkWarningDialogControl} = useGlobalDialogsControlContext()
  const composeIntent = useComposeIntent()
  const requireAuth = useRequireAuth()
  return useCallback(
    (href: string) => {
      const compose = composeIntentFromLink(href)
      if (compose) {
        requireAuth(() =>
          composeIntent({...compose, imageUrisStr: null, videoUri: null}),
        )
        return
      }
      linkWarningDialogControl.open({displayText: '', href})
    },
    [linkWarningDialogControl, composeIntent, requireAuth],
  )
}
