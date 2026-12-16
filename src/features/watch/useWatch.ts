import {useEffect, useState} from 'react'

import {deviceLocales} from '#/locale/deviceLocales'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePostFeedQuery} from '#/state/queries/post-feed'
import {usePublicationProfiles} from '#/screens/Publisher/components/covers'
import {type PostArticle} from '#/features/articles/articles'
import {articleModeration} from '#/features/articles/moderation'
import {useNewsPreferences} from '#/features/newsPreferences'
import {useExcludedPublications} from '#/features/newsPreferences/excluded'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {articlesFromPublisherFeed} from '#/features/publishers/articles'
import {publisherFeedDescriptor} from '#/features/publishers/feedDescriptor'
import {publisherProfileBatches} from '#/features/publishers/profiles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {useDeviceLocation} from '#/features/today/location'
import {countryCode} from '#/features/today/personalise'
import {countriesOfPlaces} from '#/features/today/plan'
import {planWatch, type WatchPlan, type WatchReader} from './plan'
import {toWatchVideo, type WatchVideo} from './videos'

/** A Watch video with the publication post it came from. */
export type WatchItem = WatchVideo & {article: PostArticle}

/** Pages of uploaded video read before Watch is planned: about 90 posts. */
const UPLOAD_PAGES = 3

/*
 * HOOK(video, EUR-580): Watch reads video posts and YouTube links from
 * publications' Bluesky accounts because the news API does not mark articles
 * as video. Source it from the API once it flags video (EUR-580 video feeds).
 */
/**
 * Everything Watch shows, planned for the reader: their followed
 * publications, places and languages from onboarding, or their device's
 * country and their Bluesky or device languages when they have none (signed
 * out, or setup skipped).
 * Today's Watch section reads the same plan.
 */
export function useWatch() {
  const opts = useModerationOpts()
  const registry = usePublisherRegistry()
  const {followed} = usePublicationProfiles(
    registry.publishers,
    registry.pending ? [] : publisherProfileBatches(registry),
  )
  /* Publications unticked in Mu Social stay off Watch (Barry, 2026-12-16). */
  const excluded = useExcludedPublications()
  const followedDids = registry.publishers
    .filter(p => followed.has(p.did) && !excluded.has(p.did))
    .map(p => p.did)

  const {preferences} = useNewsPreferences()
  const onboarded = !!preferences.onboarded
  const {location} = useDeviceLocation()
  const here = location.status === 'found' ? location.country : undefined
  const deviceCountry = countryCode(
    deviceLocales.find(locale => !!locale.regionCode)?.regionCode ?? undefined,
  )
  const home = countryCode(preferences.home) ?? here ?? deviceCountry
  /* The same news languages as Stories and the story page. */
  const languages = useNewsLanguages()

  const uploads = usePostFeedQuery(publisherFeedDescriptor('videos'))
  const followedUploads = usePostFeedQuery(
    publisherFeedDescriptor('videos', followedDids),
    undefined,
    {enabled: followedDids.length > 0},
  )
  /* YouTube links sit among the publications' ordinary posts. */
  const links = usePostFeedQuery(publisherFeedDescriptor('articles'))

  const pages = uploads.data?.pages.length ?? 0
  useEffect(() => {
    if (
      pages > 0 &&
      pages < UPLOAD_PAGES &&
      uploads.hasNextPage &&
      !uploads.isFetchingNextPage
    ) {
      void uploads.fetchNextPage()
    }
  }, [pages, uploads])

  const items: WatchItem[] = [uploads, followedUploads, links]
    .flatMap(query =>
      articlesFromPublisherFeed(
        query.data?.pages.flatMap(page => page.slices) ?? [],
        registry,
      ),
    )
    .filter(
      article =>
        !(
          article.media?.type === 'video' &&
          article.media.view.presentation === 'gif'
        ) && !(opts && articleModeration(article, opts).filter),
    )
    .flatMap(article => {
      const video = toWatchVideo(article.item.post)
      return video ? [{...video, article}] : []
    })

  const reader: WatchReader = {
    followed: new Set(followedDids),
    home,
    places: countriesOfPlaces(preferences.places, home),
    languages,
    excluded,
    publication: did => {
      const publisher = registry.findByDid(did)
      return publisher
        ? {country: publisher.country, language: publisher.language}
        : null
    },
  }
  /* One moment a visit, so the page does not reshuffle as it renders. */
  const [now] = useState(() => Date.now())
  const plan: WatchPlan<WatchItem> = planWatch(items, reader, now)

  return {
    plan,
    /** The reader's home country, chosen or from the device. */
    home,
    onboarded,
    isLoading: uploads.isPending || !opts,
    isError: uploads.isError && items.length === 0,
    /** When the videos last loaded; undefined until they have. */
    updatedAt:
      Math.max(uploads.dataUpdatedAt, links.dataUpdatedAt) || undefined,
    refetch: () =>
      Promise.all([
        uploads.refetch(),
        links.refetch(),
        ...(followedDids.length ? [followedUploads.refetch()] : []),
      ]),
  }
}
