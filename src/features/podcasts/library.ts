import {useSyncExternalStore} from 'react'

import {podcasts as storage} from '#/storage'
import {
  DEFAULT_SETTINGS,
  MAX_PROGRESS,
  MAX_RECENT,
  PLAYED_TAIL_SECONDS,
} from './config'
import {
  type EpisodeProgress,
  type PodcastSettings,
  type PodcastShow,
  type PodcastsLibrary,
  type PodcastSubscription,
  type PodcastTrack,
  type SyncedPodcasts,
} from './types'

/*
 * What the feature remembers: followed shows, listening positions, history,
 * queue and settings. It lives on this device, per account, and is read and
 * written from outside React as well (the player saves positions on its own
 * clock), so it is a small store rather than a context.
 */

/** Storage scope while nobody is signed in. */
const DEVICE_SCOPE = 'device'

let scope = DEVICE_SCOPE
let cache: Partial<PodcastsLibrary> = {}
const cached = new Set<keyof PodcastsLibrary>()
const listeners = new Set<() => void>()
const scopeListeners = new Set<() => void>()

function emit() {
  listeners.forEach(listener => listener())
}

/** Hear every change to the library, whichever part it is. */
export function subscribeLibrary(listener: () => void) {
  return subscribe(listener)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function read<K extends keyof PodcastsLibrary>(key: K): PodcastsLibrary[K] {
  if (!cached.has(key)) {
    let value: PodcastsLibrary[K]
    try {
      value = storage.get([scope, key])
    } catch {
      // A value this build cannot parse is treated as absent.
      value = undefined
    }
    cache[key] = value
    cached.add(key)
  }
  return cache[key]
}

function write<K extends keyof PodcastsLibrary>(
  key: K,
  value: PodcastsLibrary[K],
) {
  cache[key] = value
  cached.add(key)
  if (value === undefined) {
    storage.remove([scope, key])
  } else {
    storage.set([scope, key], value)
  }
  emit()
}

/**
 * Point the library at an account's data, or at the device's when signed out.
 * Listeners added with `onLibraryScopeChange` hear it first, so the player can
 * save its position under the account it belongs to.
 */
export function setLibraryScope(did: string | undefined) {
  const next = did ?? DEVICE_SCOPE
  if (next === scope) return
  scopeListeners.forEach(listener => listener())
  scope = next
  cache = {}
  cached.clear()
  emit()
}

/** The account the library is pointed at, or undefined while signed out. */
export function getLibraryScope(): string | undefined {
  return scope === DEVICE_SCOPE ? undefined : scope
}

export function onLibraryScopeChange(listener: () => void) {
  scopeListeners.add(listener)
  return () => {
    scopeListeners.delete(listener)
  }
}

function useLibraryValue<K extends keyof PodcastsLibrary>(
  key: K,
): PodcastsLibrary[K] {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => undefined,
  )
}

/*
 * Settings
 */

export function getSettings(): PodcastSettings {
  return {...DEFAULT_SETTINGS, ...read('settings')}
}

export function updateSettings(patch: Partial<PodcastSettings>) {
  write('settings', {...read('settings'), ...patch})
}

export function usePodcastSettings(): PodcastSettings {
  const stored = useLibraryValue('settings')
  return {...DEFAULT_SETTINGS, ...stored}
}

/*
 * Followed shows
 */

const NO_SUBSCRIPTIONS: PodcastSubscription[] = []

export function getSubscriptions(): PodcastSubscription[] {
  return read('subscriptions') ?? NO_SUBSCRIPTIONS
}

export function usePodcastSubscriptions(): PodcastSubscription[] {
  return useLibraryValue('subscriptions') ?? NO_SUBSCRIPTIONS
}

export function useIsFollowing(feedUrl: string): boolean {
  return usePodcastSubscriptions().some(s => s.feedUrl === feedUrl)
}

/**
 * Follow a show, or refresh the title and artwork kept for one already
 * followed. New shows go first.
 */
export function follow(
  show: Pick<PodcastShow, 'feedUrl' | 'title' | 'author' | 'imageUrl'>,
) {
  const current = getSubscriptions()
  const existing = current.find(s => s.feedUrl === show.feedUrl)
  const entry: PodcastSubscription = {
    feedUrl: show.feedUrl,
    title: show.title,
    author: show.author,
    imageUrl: show.imageUrl,
    addedAt: existing?.addedAt ?? new Date().toISOString(),
  }
  write(
    'subscriptions',
    existing
      ? current.map(s => (s === existing ? entry : s))
      : [entry, ...current],
  )
}

export function unfollow(feedUrl: string) {
  write(
    'subscriptions',
    getSubscriptions().filter(s => s.feedUrl !== feedUrl),
  )
}

/**
 * A followed show is now read from another address (the one Apple lists it
 * at): the follow moves to it, unless that address is followed already.
 */
export function moveSubscription(from: string, to: string) {
  const current = getSubscriptions()
  const existing = current.find(s => s.feedUrl === from)
  if (!existing) return
  write(
    'subscriptions',
    current.some(s => s.feedUrl === to)
      ? current.filter(s => s !== existing)
      : current.map(s => (s === existing ? {...existing, feedUrl: to} : s)),
  )
}

/**
 * Keep a followed show's card in step with its feed, which is where a new
 * cover or a renamed show is first seen. Does nothing for other shows.
 */
export function refreshSubscription(show: PodcastShow) {
  const existing = getSubscriptions().find(s => s.feedUrl === show.feedUrl)
  if (!existing) return
  if (
    existing.title === show.title &&
    existing.author === show.author &&
    existing.imageUrl === show.imageUrl
  ) {
    return
  }
  follow(show)
}

/*
 * What follows the account (see `sync.ts`)
 */

export function getSynced(): SyncedPodcasts | undefined {
  return read('synced')
}

/**
 * Take the outcome of a sync as this device's followed shows and settings,
 * and remember it as what the device and the account agree on.
 */
export function applySynced(value: SyncedPodcasts) {
  write('synced', value)
  write('subscriptions', value.shows)
  const stored = read('settings')
  const settings = {...stored, ...value.settings}
  if (JSON.stringify(settings) !== JSON.stringify(stored ?? {})) {
    write('settings', settings)
  }
}

/*
 * Listening positions
 */

const NO_PROGRESS: Record<string, EpisodeProgress> = {}

export function getProgress(episodeId: string): EpisodeProgress | undefined {
  return (read('progress') ?? NO_PROGRESS)[episodeId]
}

export function useEpisodeProgress(
  episodeId: string,
): EpisodeProgress | undefined {
  return (useLibraryValue('progress') ?? NO_PROGRESS)[episodeId]
}

export function useAllProgress(): Record<string, EpisodeProgress> {
  return useLibraryValue('progress') ?? NO_PROGRESS
}

/**
 * Remember where an episode was left. Within the last half minute it counts
 * as played, and the position goes back to the start for the next listen.
 */
export function saveProgress(
  episodeId: string,
  position: number,
  duration: number | undefined,
) {
  const played =
    !!duration && duration > 0 && position >= duration - PLAYED_TAIL_SECONDS
  setProgress(episodeId, {
    position: played ? 0 : Math.max(0, Math.floor(position)),
    duration: duration && duration > 0 ? Math.round(duration) : undefined,
    played: played || getProgress(episodeId)?.played || undefined,
    updatedAt: Date.now(),
  })
}

export function markPlayed(episodeId: string, played: boolean) {
  const existing = getProgress(episodeId)
  setProgress(episodeId, {
    position: played ? 0 : (existing?.position ?? 0),
    duration: existing?.duration,
    played: played || undefined,
    updatedAt: Date.now(),
  })
}

function setProgress(episodeId: string, entry: EpisodeProgress) {
  let next = {...read('progress'), [episodeId]: entry}
  const ids = Object.keys(next)
  if (ids.length > MAX_PROGRESS) {
    // Drop the oldest tenth in one go, so trimming is not paid on every save.
    const keep = ids
      .sort((x, y) => next[y].updatedAt - next[x].updatedAt)
      .slice(0, Math.floor(MAX_PROGRESS * 0.9))
    next = Object.fromEntries(keep.map(id => [id, next[id]]))
  }
  write('progress', next)
}

/**
 * Set where an episode starts from next, as when a comment's time is tapped.
 * Unlike `saveProgress` it clears "played": the listener asked for that
 * second, finished episode or not.
 */
export function setResumePosition(episodeId: string, seconds: number) {
  setProgress(episodeId, {
    position: Math.max(0, Math.floor(seconds)),
    duration: getProgress(episodeId)?.duration,
    updatedAt: Date.now(),
  })
}

/** Where to start an episode from: where it was left, unless it was finished. */
export function resumePosition(episodeId: string): number {
  const progress = getProgress(episodeId)
  if (!progress || progress.played) return 0
  return progress.position > 5 ? progress.position : 0
}

/*
 * History, queue and the player's last track
 */

const NO_TRACKS: PodcastTrack[] = []

export function useRecentTracks(): PodcastTrack[] {
  return useLibraryValue('recent') ?? NO_TRACKS
}

export function addRecent(track: PodcastTrack) {
  const rest = (read('recent') ?? NO_TRACKS).filter(t => t.id !== track.id)
  write('recent', [track, ...rest].slice(0, MAX_RECENT))
}

export function removeRecent(episodeId: string) {
  write(
    'recent',
    (read('recent') ?? NO_TRACKS).filter(t => t.id !== episodeId),
  )
}

export function getQueue(): PodcastTrack[] {
  return read('queue') ?? NO_TRACKS
}

export function setQueue(queue: PodcastTrack[]) {
  write('queue', queue)
}

export function usePodcastQueue(): PodcastTrack[] {
  return useLibraryValue('queue') ?? NO_TRACKS
}

export function getCurrentTrack(): PodcastTrack | undefined {
  return read('current')
}

export function setCurrentTrack(track: PodcastTrack | undefined) {
  write('current', track)
}
