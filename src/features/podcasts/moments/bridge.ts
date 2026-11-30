import {
  registerSeekTarget,
  reportPlaybackPosition,
} from '#/features/mediaTime/playback'
import {PODCAST_MOMENTS_ENABLED} from '../config'
import {
  getPlayerState,
  pausePlayback,
  playTrackAt,
  subscribePlayer,
} from '../player/store'
import {episodeAnchorUri} from './anchor'

/*
 * The comment screens were built for video posts. They know a video by its
 * post, ask a register where that post's video is, and ask it to jump. This
 * tells that register about the podcast player, under the episode's anchor
 * post, so the same screens follow an episode.
 */

let started = false
let registered: {uri: string; remove: () => void} | undefined

/** Start reporting the podcast player to the comment screens. Runs once. */
export function startMomentsBridge() {
  if (started || !PODCAST_MOMENTS_ENABLED) return
  started = true
  subscribePlayer(report)
  report()
}

function report() {
  const {track, position, duration, unloaded, status} = getPlayerState()
  const uri = track ? episodeAnchorUri(track.feedUrl, track.id) : undefined

  if (uri !== registered?.uri) {
    registered?.remove()
    registered = undefined
    if (uri && track) {
      registered = {
        uri,
        remove: registerSeekTarget(uri, {
          seek: seconds => playTrackAt(track, seconds),
          pause: pausePlayback,
          // There is one player and it is over every screen.
          isActive: () => true,
        }),
      }
    }
  }

  // While a source loads the engine reports zero, which is not a position.
  if (uri && track && !unloaded && status !== 'loading') {
    reportPlaybackPosition(uri, position, duration || track.duration)
  }
}
