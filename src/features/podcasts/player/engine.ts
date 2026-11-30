import {createVideoPlayer, type VideoPlayer} from 'expo-video'

import {coverUrl} from '../cover'
import {
  type Engine,
  type EngineListener,
  type EngineStatus,
} from './engine.types'

/**
 * The live player, for the full player's video view to attach to. Null while
 * nothing is loaded.
 */
let activePlayer: VideoPlayer | null = null

export function getActivePlayer(): VideoPlayer | null {
  return activePlayer
}

/**
 * iOS and Android playback, on `expo-video`'s player. It runs with no view
 * attached for audio, and the full player attaches one for a video episode. The
 * app already ships it, it plays every format podcasts come in, and it does
 * the two things a podcast player needs from the system, which are playing on
 * with mu in the background and showing the episode on the lock screen.
 *
 * Both need the `expo-video` config plugin's `supportsBackgroundPlayback`
 * (see app.config.js), so they arrive with a new native build, not an update.
 */
export function createEngine(listener: EngineListener): Engine {
  let player: VideoPlayer | null = null
  let subscriptions: {remove: () => void}[] = []
  /** Where to start once the source has loaded; seeking before is dropped. */
  let pendingSeek: number | null = null
  /**
   * Counts loads, so a source that finishes loading after the listener moved
   * on to another episode does not start playing.
   */
  let generation = 0

  function ensurePlayer(skipBack: number, skipForward: number): VideoPlayer {
    if (player) return player
    /*
     * The lock screen's skip buttons take their step from the player's build
     * options, so a changed skip setting applies from the next time playback
     * is started fresh.
     */
    const created = createVideoPlayer(null, {
      seekBackwardIncrement: skipBack,
      seekForwardIncrement: skipForward,
    })
    created.staysActiveInBackground = true
    created.showNowPlayingNotification = true
    created.audioMixingMode = 'doNotMix'
    created.preservesPitch = true
    created.timeUpdateEventInterval = 1
    created.loop = false

    subscriptions = [
      created.addListener('statusChange', ({status}) => {
        const mapped: EngineStatus = status === 'readyToPlay' ? 'ready' : status
        listener.onState(
          mapped === 'error'
            ? {status: mapped, isPlaying: false}
            : {status: mapped},
        )
      }),
      created.addListener('sourceLoad', ({duration}) => {
        if (pendingSeek !== null) {
          created.currentTime = pendingSeek
          pendingSeek = null
        }
        listener.onState({
          status: 'ready',
          duration: Number.isFinite(duration) ? duration : 0,
        })
      }),
      created.addListener('playingChange', ({isPlaying}) => {
        listener.onState({isPlaying, position: created.currentTime})
      }),
      created.addListener('timeUpdate', ({currentTime}) => {
        if (pendingSeek !== null) return
        listener.onState({position: currentTime})
      }),
      created.addListener('playToEnd', () => {
        listener.onState({isPlaying: false})
        listener.onEnded()
      }),
    ]

    player = created
    activePlayer = created
    return created
  }

  return {
    load(track, options) {
      const current = ensurePlayer(
        options.skipBackSeconds,
        options.skipForwardSeconds,
      )
      const mine = ++generation
      pendingSeek = options.position > 0 ? options.position : null
      // Only matters while the full player is showing a video episode.
      current.keepScreenOnWhilePlaying = !!track.video
      listener.onState({
        status: 'loading',
        isPlaying: false,
        position: options.position,
        duration: track.duration ?? 0,
      })
      current
        .replaceAsync({
          uri: track.audioUrl,
          metadata: {
            title: track.title,
            artist: track.showTitle,
            artwork: coverUrl(track.imageUrl || track.showImageUrl, 256),
          },
        })
        .then(() => {
          if (mine !== generation || player !== current) return
          current.playbackRate = options.rate
          if (options.autoplay) current.play()
        })
        .catch(() => {
          if (mine !== generation) return
          listener.onState({status: 'error', isPlaying: false})
        })
    },
    play() {
      player?.play()
    },
    pause() {
      player?.pause()
    },
    seekTo(seconds) {
      if (!player) return
      if (player.status === 'readyToPlay') {
        player.currentTime = seconds
      } else {
        pendingSeek = seconds
      }
      listener.onState({position: seconds})
    },
    setRate(rate) {
      if (player) player.playbackRate = rate
    },
    stop() {
      generation++
      pendingSeek = null
      subscriptions.forEach(sub => sub.remove())
      subscriptions = []
      /*
       * Released rather than kept: a live player holds the audio session and
       * the lock-screen card, which should both go when the listener closes
       * the player.
       */
      player?.release()
      player = null
      activePlayer = null
      listener.onState({
        status: 'idle',
        isPlaying: false,
        position: 0,
        duration: 0,
      })
    },
  }
}
