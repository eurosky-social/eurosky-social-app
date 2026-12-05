import {useSyncExternalStore} from 'react'

import {
  addRecent,
  getCurrentTrack,
  getQueue,
  getSettings,
  markPlayed,
  onLibraryScopeChange,
  resumePosition,
  saveProgress,
  setCurrentTrack,
  setQueue,
  setResumePosition,
  updateSettings,
} from '../library'
import {type PodcastTrack} from '../types'
import {createEngine} from './engine'
import {type Engine, type EngineState} from './engine.types'

/*
 * The player. One for the whole app, held outside React so that leaving a
 * screen, or the whole interface going to the background, never touches
 * playback. Screens read it with `usePlayer` and call the functions below.
 */

export type SleepTimer =
  | {
      kind: 'until'
      /** Epoch milliseconds. */
      at: number
      /** The length it was set for, to mark the chosen option. */
      minutes: number
    }
  | {kind: 'episode'}

export type PlayerState = EngineState & {
  track: PodcastTrack | null
  rate: number
  sleep: SleepTimer | null
  /**
   * The episode was brought back from the last session and has not been
   * handed to the engine yet: there is no media, and so no picture, to show.
   */
  unloaded: boolean
}

/** Seconds between saves of the listening position while playing. */
const SAVE_EVERY = 10

let state: PlayerState = {
  track: null,
  status: 'idle',
  isPlaying: false,
  position: 0,
  duration: 0,
  rate: 1,
  sleep: null,
  unloaded: false,
}

const listeners = new Set<() => void>()
let engine: Engine | null = null
let lastSavedAt = 0
let sleepTimeout: ReturnType<typeof setTimeout> | null = null
/**
 * A source is loading and has not reached its starting position. Until it
 * does the engine reports zero, which must not be saved over the real one.
 */
let settling = false

function set(patch: Partial<PlayerState>) {
  state = {...state, ...patch}
  listeners.forEach(listener => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The player as it is now, for code outside React. */
export function getPlayerState(): PlayerState {
  return state
}

/** Hear every change to the player, for code outside React. */
export function subscribePlayer(listener: () => void) {
  return subscribe(listener)
}

export function usePlayer(): PlayerState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  )
}

/**
 * One field of the player, for components that should not redraw on every
 * second of playback (an episode row only cares whether it is the one
 * playing).
 */
export function usePlayerSelector<T>(select: (s: PlayerState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(state),
  )
}

function getEngine(): Engine {
  if (engine) return engine
  engine = createEngine({
    onState(patch) {
      if (patch.status === 'ready' || patch.status === 'error') settling = false
      set(patch)
      if (patch.position !== undefined && state.isPlaying) {
        if (Math.abs(patch.position - lastSavedAt) >= SAVE_EVERY) persist()
      }
      if (patch.isPlaying === false) persist()
    },
    onEnded() {
      const ended = state.track
      if (ended) markPlayed(ended.id, true)
      const sleepingAtEnd = state.sleep?.kind === 'episode'
      if (sleepingAtEnd) clearSleepTimer()
      if (!sleepingAtEnd && getSettings().continuous && playNext()) return
      // Back to the start, so play replays it on every platform.
      engine?.seekTo(0)
    },
    onRemoteNext() {
      playNext()
    },
  })
  return engine
}

function persist() {
  const {track, position, duration} = state
  if (!track || state.unloaded || settling) return
  lastSavedAt = position
  saveProgress(track.id, position, duration || track.duration)
}

function loadOptions(position: number, autoplay: boolean) {
  const settings = getSettings()
  return {
    position,
    autoplay,
    rate: settings.playbackRate,
    skipBackSeconds: settings.skipBackSeconds,
    skipForwardSeconds: settings.skipForwardSeconds,
  }
}

/** Play an episode from where it was left, replacing whatever is playing. */
export function playTrack(track: PodcastTrack) {
  if (state.track?.id === track.id && !state.unloaded) {
    getEngine().play()
    return
  }
  persist()
  set({unloaded: false})
  const position = resumePosition(track.id)
  lastSavedAt = position
  set({track, rate: getSettings().playbackRate})
  setCurrentTrack(track)
  addRecent(track)
  // An episode started by hand should not also wait in the queue.
  const queue = getQueue()
  if (queue.some(t => t.id === track.id)) {
    setQueue(queue.filter(t => t.id !== track.id))
  }
  settling = true
  getEngine().load(track, loadOptions(position, true))
}

/** Play an episode from a given second, whatever was saved for it. */
export function playTrackAt(track: PodcastTrack, seconds: number) {
  if (state.track?.id === track.id && !state.unloaded) {
    seekTo(seconds)
    getEngine().play()
    return
  }
  // Saved first: loading reads the starting position from the library.
  persist()
  setResumePosition(track.id, seconds)
  playTrack(track)
}

export function pausePlayback() {
  if (state.track && !state.unloaded && state.isPlaying) getEngine().pause()
}

export function togglePlayback() {
  const {track} = state
  if (!track) return
  if (state.unloaded) {
    // The episode restored from the last session, played for the first time.
    set({unloaded: false})
    const position = resumePosition(track.id)
    lastSavedAt = position
    settling = true
    getEngine().load(track, loadOptions(position, true))
    return
  }
  if (state.isPlaying) {
    getEngine().pause()
  } else {
    getEngine().play()
  }
}

export function seekTo(seconds: number) {
  const {track, duration} = state
  if (!track) return
  const max = duration || track.duration || Infinity
  const target = Math.max(0, Math.min(seconds, max))
  if (state.unloaded) {
    // Nothing is loaded yet: move the saved position, which loading reads.
    set({position: target})
    saveProgress(track.id, target, duration || track.duration)
    return
  }
  getEngine().seekTo(target)
}

export function skipBack() {
  seekTo(state.position - getSettings().skipBackSeconds)
}

export function skipForward() {
  seekTo(state.position + getSettings().skipForwardSeconds)
}

export function setPlaybackRate(rate: number) {
  updateSettings({playbackRate: rate})
  set({rate})
  if (!state.unloaded) engine?.setRate(rate)
}

/** Start the next episode in the queue. False when the queue is empty. */
export function playNext(): boolean {
  const [next, ...rest] = getQueue()
  if (!next) return false
  setQueue(rest)
  playTrack(next)
  return true
}

/** Add an episode to the end of the queue, or play it when nothing is loaded. */
export function enqueue(track: PodcastTrack) {
  if (!state.track) {
    playTrack(track)
    return
  }
  if (state.track.id === track.id) return
  const queue = getQueue()
  if (queue.some(t => t.id === track.id)) return
  setQueue([...queue, track])
}

export function removeFromQueue(episodeId: string) {
  setQueue(getQueue().filter(t => t.id !== episodeId))
}

/** Stop playback and put the player away. The position is kept. */
export function closePlayer() {
  persist()
  clearSleepTimer()
  set({unloaded: false})
  settling = false
  // Cleared before the engine stops: its last report is a position of zero.
  set({track: null, sleep: null})
  setCurrentTrack(undefined)
  engine?.stop()
}

/**
 * Pause after a number of minutes, or at the end of the episode. `null` turns
 * the timer off.
 */
export function setSleepTimer(option: number | 'episode' | null) {
  clearSleepTimer()
  if (option === null) return
  if (option === 'episode') {
    set({sleep: {kind: 'episode'}})
    return
  }
  const ms = option * 60_000
  set({sleep: {kind: 'until', at: Date.now() + ms, minutes: option}})
  sleepTimeout = setTimeout(() => {
    sleepTimeout = null
    set({sleep: null})
    engine?.pause()
  }, ms)
}

function clearSleepTimer() {
  if (sleepTimeout) clearTimeout(sleepTimeout)
  sleepTimeout = null
  if (state.sleep) set({sleep: null})
}

/**
 * Bring back the episode the player held last time, paused where it was left,
 * without touching the network: its audio loads on the first press of play.
 * Called when the app starts and when the account changes.
 */
export function restorePlayer() {
  if (state.track) return
  const track = getCurrentTrack()
  if (!track) return
  set({unloaded: true})
  set({
    track,
    status: 'idle',
    isPlaying: false,
    position: resumePosition(track.id),
    duration: track.duration ?? 0,
    rate: getSettings().playbackRate,
  })
}

/*
 * The library is about to point at another account: save this one's position
 * under it and stop, so one account's listening never carries into another's.
 */
onLibraryScopeChange(() => {
  persist()
  clearSleepTimer()
  set({unloaded: false})
  settling = false
  set({track: null, sleep: null})
  engine?.stop()
})

/** Save the position when the page goes away; `pause` events do not fire then. */
if (
  typeof window !== 'undefined' &&
  typeof window.addEventListener === 'function'
) {
  window.addEventListener('pagehide', () => persist())
}
