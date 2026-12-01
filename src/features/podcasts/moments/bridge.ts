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
import {episodeUrl} from './episodeLink'

/*
 * The comments-on-video code keeps a register of where each video is and
 * which player can jump, keyed by the video's post. An episode has no post,
 * so the podcast player reports under the episode's address instead. With
 * that, a time link on a comment jumps the player, the composer knows the
 * second being listened to, and the strip of comments follows playback.
 */

let started = false
let registered: {key: string; remove: () => void} | undefined

/** Start reporting the podcast player to the comment code. Runs once. */
export function startMomentsBridge() {
  if (started || !PODCAST_MOMENTS_ENABLED) return
  started = true
  subscribePlayer(report)
  report()
}

function report() {
  const {track, position, duration, unloaded, status} = getPlayerState()
  const key = track ? episodeUrl(track.feedUrl, track.id) : undefined

  if (key !== registered?.key) {
    registered?.remove()
    registered = undefined
    if (key && track) {
      registered = {
        key,
        remove: registerSeekTarget(key, {
          seek: seconds => playTrackAt(track, seconds),
          pause: pausePlayback,
          // There is one player and it is over every screen.
          isActive: () => true,
        }),
      }
    }
  }

  // While a source loads the engine reports zero, which is not a position.
  if (key && track && !unloaded && status !== 'loading') {
    reportPlaybackPosition(key, position, duration || track.duration)
  }
}
