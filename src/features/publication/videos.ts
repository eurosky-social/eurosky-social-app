import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {usePostFeedQuery} from '#/state/queries/post-feed'
import {articleModeration} from '#/features/articles/moderation'
import {articlesFromPublisherFeed} from '#/features/publishers/articles'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {toWatchVideo, type WatchVideo} from '#/features/watch/videos'

/**
 * HOOK(video, EUR-580): a publication's videos, newest first, from its
 * Bluesky posts as Watch finds them: the videos it uploaded and the YouTube
 * links among its other posts. Each opens in Watch.
 */
export function usePublicationVideos({
  did,
  enabled = true,
}: {
  did?: string
  enabled?: boolean
}) {
  const registry = usePublisherRegistry()
  const opts = useModerationOpts()
  const actor = did ?? ''
  const uploads = usePostFeedQuery(
    `author|${actor}|posts_with_video`,
    undefined,
    {
      enabled: enabled && !!did,
    },
  )
  const posts = usePostFeedQuery(
    `author|${actor}|posts_no_replies`,
    undefined,
    {
      enabled: enabled && !!did,
    },
  )
  const seen = new Set<string>()
  const videos: WatchVideo[] = [uploads, posts]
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
      if (!video || seen.has(video.uri)) return []
      seen.add(video.uri)
      return [video]
    })
    .sort((x, y) => Date.parse(y.at) - Date.parse(x.at))
  return {
    videos,
    isLoading: uploads.isLoading,
    isError: uploads.isError && posts.isError,
    hasNextPage: !!uploads.hasNextPage,
    isFetchingNextPage: uploads.isFetchingNextPage,
    fetchNextPage: () => void uploads.fetchNextPage(),
    refetch: () => {
      void uploads.refetch()
      void posts.refetch()
    },
  }
}
