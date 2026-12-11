import {useState} from 'react'
import {type ListRenderItemInfo} from 'react-native'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {HITSLOP_10} from '#/lib/constants'
import {useInitialNumToRender} from '#/lib/hooks/useInitialNumToRender'
import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {shareUrl} from '#/lib/sharing'
import {cleanError} from '#/lib/strings/errors'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {useSession} from '#/state/session'
import {Post} from '#/view/com/post/Post'
import {FAB} from '#/view/com/util/fab/FAB'
import {List} from '#/view/com/util/List'
import {useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {ArrowOutOfBoxModified_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowOutOfBox'
import {EditBig_Stroke2_Corner2_Rounded as EditBigIcon} from '#/components/icons/EditBig'
import * as Layout from '#/components/Layout'
import {ListFooter, ListMaybePlaceholder} from '#/components/Lists'
import {IS_IOS} from '#/env'
import {type TopicView} from '#/features/topics/client'
import {TopicFeedPin} from '#/features/topics/components/TopicFeedPin'
import {TOPICS_ENABLED} from '#/features/topics/config'
import {topicFromParam} from '#/features/topics/links'
import {useTopicPostsQuery, useTopicQuery} from '#/features/topics/queries'
import {cleanTopic} from '#/features/topics/tag'
import {type app} from '#/lexicons'

const renderItem = ({
  item,
}: ListRenderItemInfo<app.bsky.feed.defs.PostView>) => <Post post={item} />

const keyExtractor = (item: app.bsky.feed.defs.PostView) => item.uri

/**
 * A topic's page: the posts that chose the topic and the posts with its
 * hashtag, newest first (src/features/topics). Any spelling opens it. It
 * stands for the topic's feed too: once the feed is published, the page pins
 * it to Home. A thread started here starts with the topic.
 */
export function PostTopicScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PostTopic'>) {
  const t = useTheme()
  const {t: l} = useLingui()
  const {hasSession} = useSession()
  const {openComposer} = useOpenComposer()
  const topic = topicFromParam(route.params.topic)
  const {data: info} = useTopicQuery(topic)
  const title = info?.displayName ?? cleanTopic(topic)
  const feed =
    hasSession && info?.feed
      ? {uri: info.feed, displayName: info.displayName}
      : undefined

  const onShare = () => {
    void shareUrl(toShareUrl(`/topics/${encodeURIComponent(title)}`))
  }

  return (
    <Layout.Screen testID="postTopicScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        {/* Balances the pin on the right: iOS centres the name. */}
        {feed && IS_IOS ? <Layout.Header.Slot /> : null}
        <Layout.Header.Content>
          <Layout.Header.TitleText>{title}</Layout.Header.TitleText>
          {info && info.postCount > 0 ? (
            <Layout.Header.SubtitleText>
              <TopicCounts topic={info} />
            </Layout.Header.SubtitleText>
          ) : null}
        </Layout.Header.Content>
        {feed ? (
          <Layout.Header.Slot>
            <TopicFeedPin feed={feed} />
          </Layout.Header.Slot>
        ) : null}
        <Layout.Header.Slot>
          <Button
            label={l`Share`}
            size="small"
            variant="ghost"
            color="primary"
            shape="round"
            onPress={onShare}
            hitSlop={HITSLOP_10}
            style={[{right: -3}]}>
            <ButtonIcon icon={ShareIcon} size="md" />
          </Button>
        </Layout.Header.Slot>
      </Layout.Header.Outer>
      {TOPICS_ENABLED ? (
        <TopicPosts topic={topic} />
      ) : (
        <ListMaybePlaceholder
          isLoading={false}
          emptyTitle={l`Topics aren't available yet`}
          emptyMessage={l`This app can't show a topic's posts yet.`}
        />
      )}
      {TOPICS_ENABLED && hasSession ? (
        <FAB
          testID="composeFAB"
          onPress={() => openComposer({logContext: 'Fab', topic: title})}
          icon={<EditBigIcon size="lg" fill={t.palette.white} />}
          accessibilityRole="button"
          accessibilityLabel={l`New post`}
          accessibilityHint=""
        />
      ) : null}
    </Layout.Screen>
  )
}

function TopicCounts({topic}: {topic: TopicView}) {
  const {t: l} = useLingui()
  const posts = plural(topic.postCount, {one: '# post', other: '# posts'})
  const people = plural(topic.authorCount, {
    one: '# person',
    other: '# people',
  })
  return l({
    message: `${posts} · ${people} this week`,
    comment:
      'Recent posts and people for a topic, under its name on the topic page, e.g. “66 posts · 12 people this week”',
  })
}

function TopicPosts({topic}: {topic: string}) {
  const {t: l} = useLingui()
  const initialNumToRender = useInitialNumToRender()
  const [isPTR, setIsPTR] = useState(false)
  const {
    data,
    isFetched,
    isLoading,
    isError,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useTopicPostsQuery(topic)
  const posts = data?.pages.flatMap(page => page.posts) ?? []

  const onRefresh = async () => {
    setIsPTR(true)
    await refetch()
    setIsPTR(false)
  }

  const onEndReached = () => {
    if (isFetchingNextPage || !hasNextPage || error) return
    void fetchNextPage()
  }

  if (posts.length < 1) {
    return (
      <ListMaybePlaceholder
        isLoading={isLoading || !isFetched}
        isError={isError}
        errorMessage={l`This topic's posts couldn't be loaded.`}
        onRetry={refetch}
        emptyType="results"
        emptyTitle={l`No posts yet`}
        emptyMessage={l`Nobody has posted about this topic yet. Add it to a post to be the first.`}
      />
    )
  }

  return (
    <List
      data={posts}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      refreshing={isPTR}
      onRefresh={() => void onRefresh()}
      onEndReached={onEndReached}
      onEndReachedThreshold={4}
      desktopFixedHeight
      ListFooterComponent={
        <ListFooter
          isFetchingNextPage={isFetchingNextPage}
          error={cleanError(error)}
          onRetry={fetchNextPage}
        />
      }
      initialNumToRender={initialNumToRender}
      windowSize={11}
    />
  )
}
