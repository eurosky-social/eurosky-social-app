import {ActivityIndicator, View} from 'react-native'
import {moderatePost} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {useSetTitle} from '#/lib/hooks/useSetTitle'
import {
  type CommonNavigatorParams,
  type NativeStackScreenProps,
} from '#/lib/routes/types'
import {makeRecordUri} from '#/lib/strings/url-helpers'
import {POST_TOMBSTONE, usePostShadow} from '#/state/cache/post-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import * as Layout from '#/components/Layout'
import {BackBar} from '#/components/news/BackBar'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {Text} from '#/components/Typography'
import {useRecordRead} from '#/features/recentlyRead'
import {StoriesWidth} from '#/features/stories/components/StoriesWidth'
import {ConversationList} from '#/features/stories/components/StoryConversation'
import {relatedVideos} from '#/features/watch/related'
import {useWatch} from '#/features/watch/useWatch'
import {
  splitVideoText,
  useWatchVideoConversation,
  useWatchVideoQuery,
} from '#/features/watch/videoPage'
import {toWatchVideo, watchVideoHref} from '#/features/watch/videos'
import {type app} from '#/lexicons'
import {UpNext} from './components/UpNext'
import {VideoDetails} from './components/VideoDetails'
import {VideoStage} from './components/VideoStage'

/** The Up next column beside the player on wide screens, as on YouTube. */
const ASIDE_WIDTH = 400
/** Videos listed in Up next: beside the player, and above the conversation on phones. */
const UP_NEXT = 12
const UP_NEXT_PHONE = 6

/**
 * A video's page on Watch, laid out like YouTube's watch page in the
 * Stories pages' language: on wide screens the player, its details and the
 * conversation in the main column with Up next beside it; on phones one
 * column, with Up next before the conversation.
 */
export function WatchVideoScreen({
  route,
}: NativeStackScreenProps<CommonNavigatorParams, 'WatchVideo'>) {
  const {t: l} = useLingui()
  const surfaces = useNewsSurfaces()
  const {name, rkey} = route.params
  const uri = makeRecordUri(name, 'app.bsky.feed.post', rkey)
  const query = useWatchVideoQuery({uri})
  const post = query.data?.post
  const record = post?.record as app.bsky.feed.post.Main | undefined
  const title = record?.text ? splitVideoText(record.text).title : undefined
  useSetTitle(title || l`Video`)
  const video = post ? toWatchVideo(post) : null
  useRecordRead(
    post && title
      ? {
          href: watchVideoHref(post),
          kind: 'video',
          title,
          source: post.author.displayName?.trim() || post.author.handle,
          image: video?.card.thumbnail ?? undefined,
        }
      : undefined,
  )
  return (
    <Layout.Screen
      testID="watchVideoScreen"
      noCenterBorders
      style={{backgroundColor: surfaces.page}}>
      <BackBar title={l({message: 'Video', context: 'video page header'})} />
      <Layout.Content>
        <View style={[a.pt_lg, a.pb_5xl]}>
          <StoriesWidth>
            {post ? (
              <VideoPage key={post.uri} post={post} rkey={rkey} />
            ) : query.isError ? (
              <Message
                text={l`This video couldn’t be loaded. It may have been deleted.`}
              />
            ) : (
              <View style={[a.py_5xl, a.align_center]}>
                <ActivityIndicator />
              </View>
            )}
          </StoriesWidth>
        </View>
      </Layout.Content>
    </Layout.Screen>
  )
}

function VideoPage({
  post: rawPost,
  rkey,
}: {
  post: app.bsky.feed.defs.PostView
  rkey: string
}) {
  const {t: l} = useLingui()
  const {gtTablet} = useBreakpoints()
  const moderationOpts = useModerationOpts()
  const post = usePostShadow(rawPost)
  const {plan} = useWatch()
  const conversation = useWatchVideoConversation(rawPost.uri)

  if (post === POST_TOMBSTONE) {
    return <Message text={l`This video has been deleted.`} />
  }
  if (
    moderationOpts &&
    moderatePost(rawPost, moderationOpts).ui('contentView').filter
  ) {
    return (
      <Message text={l`This video is hidden by your moderation settings.`} />
    )
  }

  const pool = [
    ...(plan.lead ? [plan.lead] : []),
    ...plan.ranked,
    ...plan.shelves.flatMap(shelf => shelf.all),
  ]
  const current = pool.find(video => video.uri.endsWith(`/${rkey}`))
  const upNext = (
    <UpNext
      videos={relatedVideos(
        pool,
        current,
        gtTablet ? UP_NEXT : UP_NEXT_PHONE,
      ).map(video => video.card)}
    />
  )
  const talk = (
    <ConversationList
      posts={conversation.posts}
      loading={conversation.loading}
      publishers={new Set([rawPost.author.did])}
    />
  )
  const main = (
    <View style={[a.gap_2xl]}>
      <VideoStage post={post} />
      <VideoDetails post={post} />
      {!gtTablet && upNext}
      {talk}
    </View>
  )

  return gtTablet ? (
    <View style={[a.flex_row, a.align_start, a.gap_3xl]}>
      <View style={[a.flex_1]}>{main}</View>
      <View style={[{width: ASIDE_WIDTH}]}>{upNext}</View>
    </View>
  ) : (
    main
  )
}

function Message({text}: {text: string}) {
  const t = useTheme()
  return (
    <Text
      style={[
        a.py_5xl,
        a.text_md,
        a.text_center,
        t.atoms.text_contrast_medium,
      ]}>
      {text}
    </Text>
  )
}
