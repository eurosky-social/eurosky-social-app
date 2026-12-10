import {useCallback, useEffect, useRef, useState} from 'react'
import {type Client} from '@atproto/lex'
import {useLingui} from '@lingui/react/macro'
import {type QueryClient, useQueryClient} from '@tanstack/react-query'

import {logger} from '#/logger'
import {useAppviewClient} from '#/state/session'
import * as Toast from '#/components/Toast'
import {fetchIsTrustedTile} from './author'
import {useIsScreenFocused} from './focus'
import {fetchTilesPaused, type TilesPolicy, useTilesPolicy} from './policy'
import {type TileRef} from './record'

/** Why a tile was not played: tiles are paused, or its author is not verified. */
export type TilePlayRefusal = 'paused' | 'untrusted'

/**
 * The two checks every play goes through, in this order, before anything of
 * the tile is loaded: tiles are not paused, and the tile's author is one of
 * our verified accounts, asked afresh. Undefined when the tile may play.
 */
export async function tileMayPlay(
  queryClient: QueryClient,
  appviewClient: Client,
  tile: TileRef | string,
): Promise<TilePlayRefusal | undefined> {
  if (await fetchTilesPaused(queryClient)) return 'paused'
  if (
    !(await fetchIsTrustedTile(queryClient, appviewClient, tile, {fresh: true}))
  ) {
    return 'untrusted'
  }
  return undefined
}

/**
 * How long the checks before a play may take. They are requests (the policy,
 * the author's verification), and one that never answers would otherwise
 * leave the card showing that it is loading for good.
 */
export const TILE_CHECKS_TIMEOUT_MS = 20e3

/** Thrown when the checks before a play did not finish in time. */
export class TileChecksTimeoutError extends Error {
  constructor() {
    super('The checks before playing this tile timed out')
  }
}

export type TilePlayResult<T> =
  {played: true; loaded: T} | {played: false; refused: TilePlayRefusal}

/**
 * Plays a tile: `load` is what gets it running, and is only called once both
 * checks have passed. Whatever `load` throws is the caller's, and so is
 * `TileChecksTimeoutError` when the checks do not finish in time: nothing is
 * loaded then either.
 */
export async function playTile<T>(
  queryClient: QueryClient,
  appviewClient: Client,
  tile: TileRef | string,
  load: () => Promise<T>,
): Promise<TilePlayResult<T>> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const refused = await Promise.race([
    tileMayPlay(queryClient, appviewClient, tile),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new TileChecksTimeoutError()),
        TILE_CHECKS_TIMEOUT_MS,
      )
    }),
  ]).finally(() => clearTimeout(timer))
  if (refused) return {played: false, refused}
  return {played: true, loaded: await load()}
}

export type TilePlayStatus = 'card' | 'loading' | 'active'

/**
 * What a tile post's embed does around its tile, the same on the web and on
 * iOS and Android: the card until it is activated (a click, or at once with
 * `autoplay`), the checks before anything is loaded and the notice when one
 * of them refuses, the tile while it runs, and the card again when it is
 * stopped, fails to load, tiles are paused under it, or its screen is left
 * (another tab, a screen opened over it): a screen that is left stays
 * mounted, and a tile left running in it would go on making its sound.
 *
 * `load` gets the tile going and resolves to whatever the embed needs to
 * show it (the loaded tile on the web; nothing on native, where mounting the
 * player is the loading). A tile that finishes loading after its embed has
 * left the screen is handed to `discard`, so that it does not stay running
 * with nothing showing it.
 */
export function useTilePlay<T>({
  tile,
  preview = false,
  autoplay = false,
  load,
  discard,
  onOpen,
  onStart,
  onStop,
}: {
  tile: TileRef
  /** Composer preview: never plays. */
  preview?: boolean
  /** Play on mount instead of waiting to be asked. */
  autoplay?: boolean
  load: () => Promise<T>
  discard?: (loaded: T) => void
  /** The checks have passed and the tile is about to load. */
  onOpen?: () => void
  /** The tile has loaded and is about to be shown. */
  onStart?: (loaded: T) => void
  /** The tile is put away: stopped, paused under it, or its screen left. */
  onStop?: () => void
}): {
  status: TilePlayStatus
  /** What `load` resolved to, while the tile runs. */
  loaded: T | undefined
  /** The policy when tiles are paused, for the card to say so. */
  paused: TilesPolicy | undefined
  activate: () => Promise<void>
  stop: () => void
  /** The running tile failed: says so, and goes back to the card. */
  fail: (reason: unknown) => void
} {
  const {t: l} = useLingui()
  const queryClient = useQueryClient()
  const appviewClient = useAppviewClient()
  const policy = useTilesPolicy()
  const focused = useIsScreenFocused()
  const focusedRef = useRef(focused)
  useEffect(() => {
    focusedRef.current = focused
  }, [focused])
  const [status, setStatus] = useState<TilePlayStatus>(
    autoplay && !preview ? 'loading' : 'card',
  )
  const [loaded, setLoaded] = useState<T | undefined>()
  const busyRef = useRef(false)
  const liveRef = useRef(true)
  useEffect(() => {
    liveRef.current = true
    return () => {
      liveRef.current = false
    }
  }, [])
  /*
   * The latest of what the callbacks below use sits in a ref, so that they
   * (and the autoplay effect that calls one of them) do not change on every
   * render.
   */
  const latest = useRef({load, discard, onOpen, onStart, onStop})
  useEffect(() => {
    latest.current = {load, discard, onOpen, onStart, onStop}
  })

  const stop = useCallback(() => {
    setLoaded(undefined)
    setStatus('card')
    latest.current.onStop?.()
  }, [])

  const fail = useCallback(
    (reason: unknown) => {
      logger.warn('tiles: could not load tile', {
        safeMessage: reason,
        uri: tile.uri,
      })
      Toast.show(l`Could not load this mini.`, {type: 'error'})
      stop()
    },
    [l, stop, tile.uri],
  )

  const activate = useCallback(async () => {
    if (preview || status === 'active' || busyRef.current) return
    busyRef.current = true
    setStatus('loading')
    try {
      const result = await playTile(queryClient, appviewClient, tile, () => {
        latest.current.onOpen?.()
        return latest.current.load()
      })
      if (!liveRef.current) {
        if (result.played) latest.current.discard?.(result.loaded)
        return
      }
      // The screen was left while the tile loaded: it does not start.
      if (!focusedRef.current) {
        if (result.played) latest.current.discard?.(result.loaded)
        setStatus('card')
        return
      }
      if (!result.played) {
        Toast.show(
          result.refused === 'paused'
            ? l`Minis are paused right now.`
            : l`This mini can't be played here: its author isn't verified.`,
          {type: 'warning'},
        )
        setStatus('card')
        return
      }
      latest.current.onStart?.(result.loaded)
      setLoaded(result.loaded)
      setStatus('active')
    } catch (e) {
      if (liveRef.current) fail(e)
    } finally {
      busyRef.current = false
    }
  }, [preview, status, queryClient, appviewClient, tile, l, fail])

  const autoplayedRef = useRef(false)
  useEffect(() => {
    if (
      !autoplay ||
      preview ||
      !policy.enabled ||
      !focused ||
      autoplayedRef.current
    ) {
      return
    }
    autoplayedRef.current = true
    void activate()
  }, [autoplay, preview, policy.enabled, focused, activate])

  // Paused while running (the switch flipped under it): the tile comes down.
  useEffect(() => {
    if (policy.enabled || status !== 'active') return
    stop()
  }, [policy.enabled, status, stop])

  // Its screen was left while it ran: the tile comes down, sound included.
  useEffect(() => {
    if (focused || status !== 'active') return
    stop()
  }, [focused, status, stop])

  return {
    status,
    loaded: status === 'active' ? loaded : undefined,
    paused: policy.enabled ? undefined : policy,
    activate,
    stop,
    fail,
  }
}
