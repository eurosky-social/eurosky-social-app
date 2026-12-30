import {
  type InfiniteData,
  keepPreviousData,
  type QueryClient,
  type QueryKey,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useAppviewClient} from '#/state/session'
import {
  fetchTopicPostsPage,
  getTopic,
  getTopicOfFeed,
  isFeedGeneratorUri,
  searchQueryOf,
  searchTopics,
  type TopicPostsPage,
  type TopicView,
} from './client'
import {TOPICS_ENABLED} from './config'
import {cleanTopic, topicKey} from './tag'

const topicSuggestionsQueryKeyRoot = 'topic-suggestions'
const topicQueryKeyRoot = 'topic'
const topicPostsQueryKeyRoot = 'topic-posts'
const feedTopicQueryKeyRoot = 'feed-topic'

/**
 * Suggestions for the composer's topic field. While the service can't be
 * reached there are none, and nothing tells the writer: they can still type
 * a new topic.
 */
export function useTopicSuggestionsQuery(typed: string) {
  const q = searchQueryOf(typed)
  return useQuery({
    queryKey: createQueryKey(topicSuggestionsQueryKeyRoot, {q: q ?? ''}),
    queryFn: () => searchTopics(q!),
    enabled: TOPICS_ENABLED && !!q,
    staleTime: STALE.SECONDS.THIRTY,
    // Keep the list steady while the next letters are asked about.
    placeholderData: keepPreviousData,
    retry: false,
  })
}

/**
 * The topic any spelling names, or null when nobody has used it yet. Keyed by
 * the topic's key, so every spelling shares one answer.
 */
export function useTopicQuery(topic: string | undefined) {
  const key = topic ? topicKey(topic) : ''
  return useQuery({
    queryKey: createQueryKey(topicQueryKeyRoot, {key}),
    queryFn: () => getTopic(topic!),
    enabled: TOPICS_ENABLED && !!key,
    staleTime: STALE.MINUTES.ONE,
    retry: false,
  })
}

/**
 * The name a topic's page shows for `topic` (any spelling): the topics
 * service's, once the page has it, else the spelling cleaned.
 */
export function topicPageTitle(queryClient: QueryClient, topic: string) {
  const info = queryClient.getQueryData<TopicView | null>(
    createQueryKey(topicQueryKeyRoot, {key: topicKey(topic)}),
  )
  return info?.displayName ?? cleanTopic(topic)
}

/**
 * The topic whose feed `feed` is (an at-uri), or null for any other feed: a
 * new thread started from that feed starts with its topic. Only feed
 * generators are asked about; nothing is asked while `feed` is undefined.
 */
export function useFeedTopicQuery(feed: string | undefined) {
  return useQuery({
    queryKey: createQueryKey(feedTopicQueryKeyRoot, {feed: feed ?? ''}),
    queryFn: () => getTopicOfFeed(feed!),
    enabled: TOPICS_ENABLED && !!feed && isFeedGeneratorUri(feed),
    staleTime: STALE.MINUTES.FIVE,
    retry: false,
  })
}

/** A topic's posts, newest first, a page at a time. */
export function useTopicPostsQuery(topic: string) {
  const appview = useAppviewClient()
  const key = topicKey(topic)
  return useInfiniteQuery<
    TopicPostsPage,
    Error,
    InfiniteData<TopicPostsPage>,
    QueryKey,
    string | undefined
  >({
    queryKey: createQueryKey(topicPostsQueryKeyRoot, {key}),
    queryFn: ({pageParam}) =>
      fetchTopicPostsPage({topic, cursor: pageParam, appview}),
    initialPageParam: undefined,
    getNextPageParam: page => page.cursor,
    enabled: TOPICS_ENABLED && !!key,
    staleTime: STALE.SECONDS.THIRTY,
  })
}
