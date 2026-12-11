import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {type ModerationDecision} from '@bsky/sdk/moderation'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {useQueryClient} from '@tanstack/react-query'

import {useNonReactiveCallback} from '#/lib/hooks/useNonReactiveCallback'
import {postUriToRelativePath, toBskyAppUrl} from '#/lib/strings/url-helpers'
import {purgeTemporaryImageFiles} from '#/state/gallery'
import {
  precacheResolveLinkQuery,
  RQKEY_GIF_ROOT,
  RQKEY_LINK_ROOT,
} from '#/state/queries/resolve-link'
import * as Toast from '#/components/Toast'
import {IS_NATIVE} from '#/env'
import {resolveComposerMediaTime} from '#/features/mediaTime/composer'
import {getCommentableMediaTime} from '#/features/mediaTime/playback'
import {type app} from '#/lexicons'

/** Native provides idle callbacks; use the next frame on web for browser support. */
function schedulePurge(callback: () => void): number {
  return IS_NATIVE
    ? requestIdleCallback(callback)
    : requestAnimationFrame(callback)
}
const cancelPurge = IS_NATIVE ? cancelIdleCallback : cancelAnimationFrame

export interface ComposerOptsPostRef {
  uri: string
  cid: string
  text: string
  langs?: string[]
  author: app.bsky.actor.defs.ProfileViewBasic
  embed?: app.bsky.feed.defs.PostView['embed']
  moderation?: ModerationDecision
}

export type OnPostSuccessData =
  | {
      replyToUri?: string
      posts: app.bsky.unspecced.getPostThreadV2.ThreadItem[]
    }
  | undefined

export type ComposerLogContext =
  'Fab' | 'PostReply' | 'QuotePost' | 'ProfileFeed' | 'Deeplink' | 'Other'

export interface ComposerOptsEditPost {
  uri: string
  text: string
  facets?: app.bsky.richtext.facet.Main[]
}

export interface ComposerOpts {
  replyTo?: ComposerOptsPostRef
  /** Release resources supplied by the caller after publishing or canceling. */
  onClose?: () => void
  onPost?: (postUri: string | undefined) => void
  onPostSuccess?: (data: OnPostSuccessData) => void
  quote?: app.bsky.feed.defs.PostView
  /**
   * A post to quote by at-uri, for callers that only have the URI. Unlike
   * `quote`, the composer fetches and checks the post itself, and drops the
   * quote if it can't be loaded or quoted.
   */
  quoteUri?: string
  mention?: string // handle of user to mention
  text?: string
  // Seed an external link-card embed without putting the URL in the text input,
  // so the composer opens to a blank message with just the card attached.
  externalUri?: string
  /**
   * EUROSKY: the at-URI of a tile to open with, from a compose intent's
   * `at-uri`. Unlike `externalUri` it has passed no check: the composer
   * attaches it through the same ones as a pasted tile.
   */
  tileUri?: string
  imageUris?: {uri: string; width: number; height: number; altText?: string}[]
  videoUri?: {uri: string; width: number; height: number}
  openGallery?: boolean
  logContext?: ComposerLogContext
  // Set to edit an existing post instead of creating a new one. Text-only.
  editPost?: ComposerOptsEditPost
  /**
   * EUROSKY: the at-uri of the feed showing where a new thread was started (a
   * home feed, or a feed's own page). When it is a topic's feed, the thread
   * starts with that topic.
   */
  startedFromFeed?: string
  /**
   * EUROSKY: the topic a new thread starts with (a topic's page), as the
   * writer's choice. The writer can change or clear it.
   */
  topic?: string
  /**
   * Eurosky: second of the replied-to post's video that the reply is about.
   * When left out, it is filled in from the player if the video was watched
   * just before replying.
   */
  mediaTime?: number
}

type StateContext = ComposerOpts | undefined
type ControlsContext = {
  openComposer: (opts: ComposerOpts) => void
  closeComposer: () => boolean
}

const stateContext = createContext<StateContext>(undefined)
stateContext.displayName = 'ComposerStateContext'
const controlsContext = createContext<ControlsContext>({
  openComposer(_opts: ComposerOpts) {},
  closeComposer() {
    return false
  },
})
controlsContext.displayName = 'ComposerControlsContext'

export function Provider({children}: React.PropsWithChildren<{}>) {
  const {_} = useLingui()
  const [state, setState] = useState<StateContext>()
  const queryClient = useQueryClient()
  const pendingPurgeRef = useRef<number | undefined>(undefined)

  function cancelPendingPurge() {
    if (pendingPurgeRef.current !== undefined) {
      cancelPurge(pendingPurgeRef.current)
      pendingPurgeRef.current = undefined
    }
  }

  useEffect(() => {
    return () => {
      if (pendingPurgeRef.current !== undefined) {
        cancelPurge(pendingPurgeRef.current)
      }
    }
  }, [])

  const openComposer = useNonReactiveCallback((opts: ComposerOpts) => {
    if (opts.quote) {
      const path = postUriToRelativePath(opts.quote.uri)
      if (path) {
        const appUrl = toBskyAppUrl(path)
        precacheResolveLinkQuery(queryClient, appUrl, {
          type: 'record',
          kind: 'post',
          record: {
            cid: opts.quote.cid,
            uri: opts.quote.uri,
          },
          view: opts.quote,
        })
      }
    }
    const author = opts.replyTo?.author || opts.quote?.author
    const isBlocked = Boolean(
      author &&
      (author.viewer?.blocking ||
        author.viewer?.blockedBy ||
        author.viewer?.blockingByList),
    )
    if (isBlocked) {
      Toast.show(_(msg`Cannot interact with a blocked user`), {
        type: 'warning',
      })
    } else {
      const mediaTime = resolveComposerMediaTime({
        explicit: opts.mediaTime,
        replyTo: opts.replyTo,
        getWatchedSeconds: getCommentableMediaTime,
      })
      /*
       * A purge scheduled by the previous composer must not delete files from
       * a composer that is opened before the callback gets to run.
       */
      cancelPendingPurge()
      setState(prevOpts => {
        if (prevOpts) {
          // Never replace an already open composer.
          return prevOpts
        }
        return {...opts, mediaTime}
      })
    }
  })

  const closeComposer = useNonReactiveCallback(() => {
    let wasOpen = !!state
    if (wasOpen) {
      state?.onClose?.()
      setState(undefined)
      cancelPendingPurge()
      pendingPurgeRef.current = schedulePurge(() => {
        pendingPurgeRef.current = undefined
        purgeTemporaryImageFiles()
        // Purging deletes cached thumbnails on disk, so remove the query
        // caches that may hold references to those now-deleted file paths.
        // Without this, restoring a draft would serve stale ResolvedLink
        // data pointing at missing files, causing "Failed to load blob".
        queryClient.removeQueries({queryKey: [RQKEY_LINK_ROOT]})
        queryClient.removeQueries({queryKey: [RQKEY_GIF_ROOT]})
      })
    }

    return wasOpen
  })

  const api = useMemo(
    () => ({
      openComposer,
      closeComposer,
    }),
    [openComposer, closeComposer],
  )

  return (
    <stateContext.Provider value={state}>
      <controlsContext.Provider value={api}>
        {children}
      </controlsContext.Provider>
    </stateContext.Provider>
  )
}

export function useComposerState() {
  return useContext(stateContext)
}

export function useComposerControls() {
  const {closeComposer} = useContext(controlsContext)
  return useMemo(() => ({closeComposer}), [closeComposer])
}

/**
 * DO NOT USE DIRECTLY. The deprecation notice as a warning only, it's not
 * actually deprecated.
 *
 * @deprecated use `#/lib/hooks/useOpenComposer` instead
 */
export function useOpenComposer() {
  const {openComposer} = useContext(controlsContext)
  return useMemo(() => ({openComposer}), [openComposer])
}
