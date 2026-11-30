import {coverUrl} from '../cover'
import {type PodcastTrack} from '../types'
import {
  type Engine,
  type EngineListener,
  type LoadOptions,
} from './engine.types'

/**
 * The media element, and the out-of-sight box it lives in while no screen is
 * showing it. Module-level because there is one player for the app, and the
 * full player needs to borrow the element to show a video episode's picture.
 */
let media: HTMLVideoElement | null = null
let parking: HTMLDivElement | null = null

function park(): HTMLDivElement {
  if (parking) return parking
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, {
    position: 'fixed',
    width: '1px',
    height: '1px',
    left: '0',
    bottom: '0',
    opacity: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
  })
  document.body.appendChild(box)
  parking = box
  return box
}

/**
 * Show the playing video inside `container` until the returned function is
 * called. The element is moved, never taken out of the page: a media element
 * removed from the document is paused by the browser, and a moved one is not.
 */
export function showVideoIn(container: HTMLElement): () => void {
  const el = media
  if (!el) return () => {}
  Object.assign(el.style, {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    backgroundColor: '#000',
    display: 'block',
  })
  container.appendChild(el)
  return () => {
    if (el.parentElement === container) park().appendChild(el)
  }
}

/** Put the playing video full screen, with the browser's own controls. */
export function enterVideoFullscreen() {
  void media?.requestFullscreen?.().catch(() => {})
}

/**
 * Web playback: one media element that outlives every screen, so playback
 * carries on across navigation and when the tab is in the background. It is a
 * `<video>` element because that plays audio files as well, and some
 * podcasts are video. The Media Session API puts the episode on the lock
 * screen, the browser's media hub and hardware media keys.
 */
export function createEngine(listener: EngineListener): Engine {
  let audio: HTMLVideoElement | null = null
  /** Where to start once the audio knows its length; seeking before fails. */
  let pendingSeek: number | null = null
  let options: LoadOptions | null = null

  function element(): HTMLVideoElement {
    if (audio) return audio
    const el = document.createElement('video')
    el.preload = 'metadata'
    // Without this, iOS Safari takes over the screen as soon as video plays.
    el.playsInline = true
    // The browser's controls only where it draws its own full-screen player.
    el.addEventListener('fullscreenchange', () => {
      el.controls = document.fullscreenElement === el
    })
    park().appendChild(el)
    media = el

    el.addEventListener('loadedmetadata', () => {
      if (pendingSeek !== null) {
        el.currentTime = pendingSeek
        pendingSeek = null
      }
      listener.onState({
        status: 'ready',
        duration: finite(el.duration),
        position: el.currentTime,
      })
      syncPositionState()
    })
    el.addEventListener('durationchange', () => {
      listener.onState({duration: finite(el.duration)})
    })
    el.addEventListener('timeupdate', () => {
      // Before the pending seek lands the element reports zero.
      if (pendingSeek !== null) return
      listener.onState({position: el.currentTime})
    })
    el.addEventListener('waiting', () => listener.onState({status: 'loading'}))
    el.addEventListener('canplay', () => listener.onState({status: 'ready'}))
    el.addEventListener('playing', () =>
      listener.onState({status: 'ready', isPlaying: true}),
    )
    el.addEventListener('play', () => {
      listener.onState({isPlaying: true})
      setPlaybackState('playing')
    })
    el.addEventListener('pause', () => {
      listener.onState({isPlaying: false, position: el.currentTime})
      setPlaybackState('paused')
    })
    el.addEventListener('ratechange', syncPositionState)
    el.addEventListener('seeked', syncPositionState)
    el.addEventListener('ended', () => {
      listener.onState({isPlaying: false})
      listener.onEnded()
    })
    el.addEventListener('error', () => {
      // Clearing the source on stop also fires an error; that one is ours.
      if (!el.getAttribute('src')) return
      listener.onState({status: 'error', isPlaying: false})
    })

    audio = el
    return el
  }

  function syncPositionState() {
    if (!audio || !('mediaSession' in navigator)) return
    const duration = finite(audio.duration)
    if (!duration) return
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: audio.playbackRate,
        position: Math.min(audio.currentTime, duration),
      })
    } catch {
      // Browsers reject a position past the duration mid-seek; the next event fixes it.
    }
  }

  function setMediaSession(track: PodcastTrack) {
    if (!('mediaSession' in navigator)) return
    const artwork = coverUrl(track.imageUrl || track.showImageUrl, 256)
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.showTitle,
      artwork: artwork ? [{src: artwork}] : [],
    })

    const handlers: [MediaSessionAction, MediaSessionActionHandler | null][] = [
      ['play', () => void audio?.play().catch(() => {})],
      ['pause', () => audio?.pause()],
      [
        'seekbackward',
        details =>
          seekBy(-(details.seekOffset || options?.skipBackSeconds || 15)),
      ],
      [
        'seekforward',
        details =>
          seekBy(details.seekOffset || options?.skipForwardSeconds || 30),
      ],
      [
        'seekto',
        details => {
          if (audio && details.seekTime != null) {
            audio.currentTime = details.seekTime
          }
        },
      ],
      ['nexttrack', () => listener.onRemoteNext()],
    ]
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // Not every browser knows every action.
      }
    }
  }

  function seekBy(delta: number) {
    if (!audio) return
    const duration = finite(audio.duration)
    const target = audio.currentTime + delta
    audio.currentTime = Math.max(
      0,
      duration ? Math.min(target, duration) : target,
    )
  }

  return {
    load(track, loadOptions) {
      const el = element()
      options = loadOptions
      pendingSeek = loadOptions.position > 0 ? loadOptions.position : null
      listener.onState({
        status: 'loading',
        isPlaying: false,
        position: loadOptions.position,
        duration: track.duration ?? 0,
      })
      el.src = track.audioUrl
      /*
       * Browsers reset the rate when the source changes, so it is set after.
       * `defaultPlaybackRate` survives the reset where it is honoured.
       */
      el.defaultPlaybackRate = loadOptions.rate
      el.playbackRate = loadOptions.rate
      setMediaSession(track)
      if (loadOptions.autoplay) {
        /*
         * Refused when no tap led here (an episode restored on page load, say).
         * The element stays paused and the play button works as usual.
         */
        el.play().catch(() => listener.onState({isPlaying: false}))
      } else {
        el.load()
      }
    },
    play() {
      audio?.play().catch(() => listener.onState({isPlaying: false}))
    },
    pause() {
      audio?.pause()
    },
    seekTo(seconds) {
      if (!audio) return
      if (audio.readyState === 0) {
        pendingSeek = seconds
      } else {
        audio.currentTime = seconds
      }
      listener.onState({position: seconds})
    },
    setRate(rate) {
      if (!audio) return
      audio.defaultPlaybackRate = rate
      audio.playbackRate = rate
    },
    stop() {
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      pendingSeek = null
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = null
        setPlaybackState('none')
      }
      listener.onState({
        status: 'idle',
        isPlaying: false,
        position: 0,
        duration: 0,
      })
    },
  }
}

function setPlaybackState(state: MediaSessionPlaybackState) {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = state
  }
}

/** A live stream or an unread file reports Infinity or NaN; both mean unknown. */
function finite(value: number): number {
  return Number.isFinite(value) ? value : 0
}
