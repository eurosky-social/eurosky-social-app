import {useState} from 'react'
import {type ListRenderItemInfo, View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'
import {type NativeStackScreenProps} from '@react-navigation/native-stack'

import {HITSLOP_10} from '#/lib/constants'
import {useInitialNumToRender} from '#/lib/hooks/useInitialNumToRender'
import {makeCustomFeedLink} from '#/lib/routes/links'
import {type CommonNavigatorParams} from '#/lib/routes/types'
import {shareUrl} from '#/lib/sharing'
import {cleanError} from '#/lib/strings/errors'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {Post} from '#/view/com/post/Post'
import {List} from '#/view/com/util/List'
import {atoms as a, useTheme} from '#/alf'
import {Button, ButtonIcon} from '#/components/Button'
import {ArrowOutOfBoxModified_Stroke2_Corner2_Rounded as ShareIcon} from '#/components/icons/ArrowOutOfBox'
import * as Layout from '#/components/Layout'
import {InlineLinkText} from '#/components/Link'
import {ListFooter, ListMaybePlaceholder} from '#/components/Lists'
import {type TopicView} from '#/features/topics/client'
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
 * hashtag, newest first (src/features/topics). Any spelling opens it.
 */
export function PostTopicScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'PostTopic'>) {
  const {t: l} = useLingui()
  const topic = topicFromParam(route.params.topic)
  const {data: info} = useTopicQuery(topic)
  const title = info?.displayName ?? cleanTopic(topic)

  const onShare = () => {
    void shareUrl(toShareUrl(`/topics/${encodeURIComponent(title)}`))
  }

  return (
    <Layout.Screen testID="postTopicScreen">
      <Layout.Header.Outer>
        <Layout.Header.BackButton />
        <Layout.Header.Content>
          <Layout.Header.TitleText>{title}</Layout.Header.TitleText>
          {info && info.postCount > 0 ? (
            <Layout.Header.SubtitleText>
              <TopicCounts topic={info} />
            </Layout.Header.SubtitleText>
          ) : null}
        </Layout.Header.Content>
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
        <TopicPosts topic={topic} feed={info?.feed} />
      ) : (
        <ListMaybePlaceholder
          isLoading={false}
          emptyTitle={l`Topics aren't available yet`}
          emptyMessage={l`This app can't show a topic's posts yet.`}
        />
      )}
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

function TopicPosts({topic, feed}: {topic: string; feed: string | undefined}) {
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
      ListHeaderComponent={feed ? <TopicFeedLink feed={feed} /> : undefined}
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

/** The topic's feed, once it is published: there it can be pinned. */
function TopicFeedLink({feed}: {feed: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const uri = new AtUri(feed)
  return (
    <View style={[a.px_lg, a.py_md, a.border_b, t.atoms.border_contrast_low]}>
      <InlineLinkText
        to={makeCustomFeedLink(uri.host, uri.rkey)}
        label={l`Open this topic as a feed`}
        style={[a.text_sm, a.leading_snug]}>
        {l`Open this topic as a feed`}
      </InlineLinkText>
    </View>
  )
}
