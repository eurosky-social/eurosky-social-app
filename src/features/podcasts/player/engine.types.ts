import {type PodcastTrack} from '../types'

export type EngineStatus = 'idle' | 'loading' | 'ready' | 'error'

export type EngineState = {
  status: EngineStatus
  isPlaying: boolean
  /** Seconds. */
  position: number
  /** Seconds. Zero until the audio's own length is known. */
  duration: number
}

export type EngineListener = {
  onState: (patch: Partial<EngineState>) => void
  onEnded: () => void
  /** The lock screen, a headset or a media key asked for the next episode. */
  onRemoteNext: () => void
}

export type LoadOptions = {
  /** Seconds to start from. */
  position: number
  rate: number
  autoplay: boolean
  /** Seconds the lock screen's skip buttons move by, where it has them. */
  skipBackSeconds: number
  skipForwardSeconds: number
}

/**
 * The one audio player behind the feature. Each platform has its own: an
 * `<audio>` element with the Media Session API on web, `expo-video`'s player
 * on iOS and Android. Both keep playing when mu is not in front.
 */
export type Engine = {
  load: (track: PodcastTrack, options: LoadOptions) => void
  play: () => void
  pause: () => void
  seekTo: (seconds: number) => void
  setRate: (rate: number) => void
  /** Stop and let go of the audio. The engine can be loaded again after. */
  stop: () => void
}
