/** A podcast as its feed describes it. */
export type PodcastShow = {
  /** The feed address, which is also the show's identity. */
  feedUrl: string
  title: string
  author?: string
  description?: string
  imageUrl?: string
  /** The show's own website. */
  link?: string
  language?: string
}

export type PodcastEpisode = {
  /** The feed's guid, or the audio address when the feed gives none. */
  id: string
  feedUrl: string
  title: string
  /** The episode's media file. Named for the usual case; see `video`. */
  audioUrl: string
  mimeType?: string
  /** The media file is video, which the full player shows. */
  video?: boolean
  /** ISO 8601. */
  publishedAt?: string
  /** Seconds, as the feed states it. The player's own reading wins once known. */
  duration?: number
  description?: string
  imageUrl?: string
}

export type PodcastFeed = {
  show: PodcastShow
  episodes: PodcastEpisode[]
}

/**
 * An episode with enough of its show to play and draw it without the feed:
 * what the player, the queue and the listening history hold.
 */
export type PodcastTrack = PodcastEpisode & {
  showTitle: string
  showImageUrl?: string
}

/** A followed show, with what its card needs while its feed loads. */
export type PodcastSubscription = {
  feedUrl: string
  title: string
  author?: string
  imageUrl?: string
  /** ISO 8601. */
  addedAt: string
}

export type EpisodeProgress = {
  /** Seconds. */
  position: number
  /** Seconds, from the player. */
  duration?: number
  /** Heard to the end, or marked so by the listener. */
  played?: boolean
  /** Epoch milliseconds, to drop the oldest when the map is trimmed. */
  updatedAt: number
}

export type PodcastSettings = {
  playbackRate: number
  skipBackSeconds: number
  skipForwardSeconds: number
  /** Play the next episode in the queue when one ends. */
  continuous: boolean
  /**
   * The listener has agreed that audio and artwork load straight from the
   * publishers. Nothing is fetched from them before.
   */
  consented: boolean
}

/** The settings that follow the account. `consented` is asked per device. */
export type SyncedSettings = Partial<
  Pick<
    PodcastSettings,
    'playbackRate' | 'skipBackSeconds' | 'skipForwardSeconds' | 'continuous'
  >
>

/** The part of the library kept on the account as well. See `sync.ts`. */
export type SyncedPodcasts = {
  shows: PodcastSubscription[]
  settings: SyncedSettings
}

/** Everything the feature remembers, per account on this device. */
export type PodcastsLibrary = {
  subscriptions?: PodcastSubscription[]
  /** By episode id. */
  progress?: Record<string, EpisodeProgress>
  /** Most recently played first. */
  recent?: PodcastTrack[]
  queue?: PodcastTrack[]
  /** What the player held when the app was last open. */
  current?: PodcastTrack
  settings?: Partial<PodcastSettings>
  /**
   * What this device and the account agreed on at the last sync, to tell
   * afterwards which of the two changed. Absent until the first sync.
   */
  synced?: SyncedPodcasts
}
