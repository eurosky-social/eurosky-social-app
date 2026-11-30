import {type Client} from '@atproto/lex'
import {updatePreferences} from '@bsky/sdk'
import {z} from 'zod'

import {isNetworkError} from '#/lib/network-error'
import {logger} from '#/logger'
import {type app} from '#/lexicons'
import {
  applySynced,
  getLibraryScope,
  getSettings,
  getSubscriptions,
  getSynced,
} from './library'
import {type PodcastSubscription, type SyncedPodcasts} from './types'

/*
 * Followed shows and playback settings follow the account from one device to
 * the next. They are kept in the account's private preferences on its PDS,
 * which only the account itself can read. Positions, history and the queue
 * stay on the device: they change every few seconds while playing, and
 * preferences are one list rewritten whole on every save.
 */

/**
 * `$type` of the podcast entry in the account's private preferences
 * (`app.bsky.actor.putPreferences`).
 *
 * Hacky, like the news prefs (`#/features/newsFeed/state/prefs.ts`): the PDS
 * refuses preferences outside the `app.bsky` namespace, so this borrows
 * Bluesky's. The preferences union is open, so the PDS stores it and other
 * clients' preference writes carry it along, but Bluesky could start
 * rejecting or dropping unknown types there. Move it to a server of our own
 * before relying on it.
 */
export const PODCAST_PREFS_TYPE = 'app.bsky.podcasts.prefs'

/** Shows kept on the account. Preferences are no place for a long list. */
export const MAX_SYNCED_SHOWS = 300

type Preference = app.bsky.actor.defs.Preferences[number]

const showSchema = z.object({
  feedUrl: z.string().min(1),
  title: z.string(),
  author: z.string().optional(),
  imageUrl: z.string().optional(),
  addedAt: z.string(),
})

/**
 * Every part is optional or has a default, so a later build can add to the
 * entry without older builds failing to read it.
 */
export const podcastPrefsSchema = z.object({
  shows: z.array(showSchema).default([]),
  settings: z
    .object({
      playbackRate: z.number(),
      skipBackSeconds: z.number(),
      skipForwardSeconds: z.number(),
      continuous: z.boolean(),
    })
    .partial()
    .default({}),
})

/** What this device would put on the account as things stand. */
export function localSnapshot(): SyncedPodcasts {
  const settings = getSettings()
  return {
    shows: getSubscriptions(),
    settings: {
      playbackRate: settings.playbackRate,
      skipBackSeconds: settings.skipBackSeconds,
      skipForwardSeconds: settings.skipForwardSeconds,
      continuous: settings.continuous,
    },
  }
}

function tidyShow(show: PodcastSubscription): PodcastSubscription {
  return {
    feedUrl: show.feedUrl,
    title: show.title,
    ...(show.author ? {author: show.author} : {}),
    ...(show.imageUrl ? {imageUrl: show.imageUrl} : {}),
    addedAt: show.addedAt,
  }
}

function sameShow(x: PodcastSubscription, y: PodcastSubscription) {
  return JSON.stringify(tidyShow(x)) === JSON.stringify(tidyShow(y))
}

/** True when two snapshots hold the same shows, in order, and settings. */
export function sameSynced(
  x: SyncedPodcasts | undefined,
  y: SyncedPodcasts | undefined,
): boolean {
  if (!x || !y) return x === y
  if (x.shows.length !== y.shows.length) return false
  if (!x.shows.every((show, i) => sameShow(show, y.shows[i]))) return false
  const keys = new Set([
    ...Object.keys(x.settings),
    ...Object.keys(y.settings),
  ]) as Set<keyof SyncedPodcasts['settings']>
  return [...keys].every(key => x.settings[key] === y.settings[key])
}

/**
 * Bring this device and the account together.
 *
 * `base` is what the two agreed on at the last sync. With it, whatever this
 * device changed since (a show followed or unfollowed, a card refreshed from
 * its feed, a setting moved) is carried onto the account's copy, and the rest
 * of the account's copy is taken as it is: that is how a show unfollowed on
 * another device stays unfollowed here. Without it, on a device's first sync,
 * nothing can be told apart from a removal, so the two lists are joined and
 * the account's settings win.
 */
export function mergePodcasts({
  local,
  base,
  remote,
}: {
  local: SyncedPodcasts
  base: SyncedPodcasts | undefined
  remote: SyncedPodcasts | undefined
}): SyncedPodcasts {
  if (!remote) return capped(local)

  if (!base) {
    const known = new Set(remote.shows.map(show => show.feedUrl))
    const shows = [
      ...remote.shows,
      ...local.shows.filter(show => !known.has(show.feedUrl)),
    ].sort((x, y) => y.addedAt.localeCompare(x.addedAt))
    return capped({shows, settings: {...local.settings, ...remote.settings}})
  }

  const baseShows = new Map(base.shows.map(show => [show.feedUrl, show]))
  const localShows = new Map(local.shows.map(show => [show.feedUrl, show]))
  const remoteUrls = new Set(remote.shows.map(show => show.feedUrl))

  const added = local.shows.filter(
    show => !baseShows.has(show.feedUrl) && !remoteUrls.has(show.feedUrl),
  )
  const kept = remote.shows
    // Unfollowed here since the last sync.
    .filter(
      show => !(baseShows.has(show.feedUrl) && !localShows.has(show.feedUrl)),
    )
    .map(show => {
      const mine = localShows.get(show.feedUrl)
      const before = baseShows.get(show.feedUrl)
      // A card this device refreshed from the feed since the last sync.
      return mine && before && !sameShow(mine, before) ? mine : show
    })

  const settings = {...remote.settings}
  for (const key of Object.keys(local.settings) as (keyof typeof settings)[]) {
    const changedHere = local.settings[key] !== base.settings[key]
    if (changedHere || settings[key] === undefined) {
      Object.assign(settings, {[key]: local.settings[key]})
    }
  }

  return capped({shows: [...added, ...kept], settings})
}

function capped(value: SyncedPodcasts): SyncedPodcasts {
  return {
    shows: value.shows.slice(0, MAX_SYNCED_SHOWS).map(tidyShow),
    settings: value.settings,
  }
}

function readStored(preferences: Preference[]): SyncedPodcasts | undefined {
  const stored = preferences.find(pref => pref.$type === PODCAST_PREFS_TYPE)
  if (!stored) return undefined
  const parsed = podcastPrefsSchema.safeParse(stored)
  if (!parsed.success) {
    // Unreadable, so this device's copy replaces it.
    logger.error('podcasts: account preferences failed validation', {
      safeMessage: parsed.error.message,
    })
    return undefined
  }
  return parsed.data
}

/** True when this device holds changes the account has not been given. */
export function hasUnsyncedChanges(): boolean {
  return !sameSynced(capped(localSnapshot()), getSynced())
}

/**
 * One round: read the account's copy, merge, write it back if the merge
 * changed it, and take the result as this device's library. The read and the
 * write are one step in the SDK, serialized with the app's other preference
 * writes, so none of them is lost.
 *
 * `did` is the account the caller means. The library may have moved to
 * another account by the time the PDS answers, and then nothing is written
 * or applied.
 */
export async function syncPodcasts(pdsClient: Client, did: string) {
  let merged: SyncedPodcasts | undefined
  await pdsClient.call(updatePreferences, current => {
    if (getLibraryScope() !== did) return false
    const remote = readStored(current)
    merged = mergePodcasts({
      local: localSnapshot(),
      base: getSynced(),
      remote,
    })
    if (sameSynced(merged, remote)) return false
    // The union's member for unknown types is branded, so ours needs a cast.
    const item = {
      ...merged,
      updatedAt: new Date().toISOString(),
      $type: PODCAST_PREFS_TYPE,
    } as unknown as Preference
    return [...current.filter(p => p.$type !== PODCAST_PREFS_TYPE), item]
  })
  if (merged && getLibraryScope() === did) applySynced(merged)
}

/**
 * `syncPodcasts`, for callers with nobody to tell: failures are swallowed.
 * Resolves to whether the round went through.
 */
export async function syncPodcastsQuietly(
  pdsClient: Client,
  did: string,
): Promise<boolean> {
  try {
    await syncPodcasts(pdsClient, did)
    return true
  } catch (error) {
    // Offline is ordinary: a later change or the next launch tries again.
    if (!isNetworkError(error)) {
      logger.error('podcasts: failed to sync with the account', {
        safeMessage: error,
      })
    }
    return false
  }
}
