import {View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {type ModerationUI} from '@bsky/sdk/moderation'

import {makeProfileLink} from '#/lib/routes/links'
import {type Shadow} from '#/state/cache/post-shadow'
import {type OnPostSuccessData} from '#/state/shell/composer'
import {type PostSource} from '#/state/unstable-post-source'
import {ReaderSeamControls} from '#/screens/PostThread/components/ReaderSeamControls'
import {type ThreadPostItem} from '#/screens/PostThread/reader'
import {atoms as a} from '#/alf'
import {DebugFieldDisplay} from '#/components/DebugFieldDisplay'
import {ContentHider} from '#/components/moderation/ContentHider'
import {PostAlerts} from '#/components/moderation/PostAlerts'
import {type AppModerationCause} from '#/components/Pills'
import {KnownLikers} from '#/components/Post/KnownLikers'
import {Features, useAnalytics} from '#/analytics'
import {type PostArticle} from '#/features/articles/articles'
import {ArticleStory} from '#/features/publishers/postPage/ArticleStory'
import {PostStory} from '#/features/publishers/postPage/PostStory'
import {type PublisherStoryKind} from '#/features/publishers/postPage/storyKind'
import {type app} from '#/lexicons'

/**
 * A publisher post as the thread anchor, in the news story layout: led by its
 * linked article or by the post itself. Publisher originals are never replies,
 * so this is always the thread root; above an opened reply it is compact.
 * The anchor's moderation boundary, alerts and action safeguards are kept; the
 * author header and controls move into the story's byline and action bar.
 */
export function ThreadItemPublisherStory({
  item,
  kind,
  story,
  post,
  contentModeration,
  additionalPostAlerts,
  showFollowButton,
  postSource,
  onPostSuccess,
  threadgateRecord,
  onOpen,
}: {
  item: ThreadPostItem
  kind: PublisherStoryKind
  story: PostArticle
  post: Shadow<app.bsky.feed.defs.PostView>
  contentModeration?: ModerationUI
  additionalPostAlerts: AppModerationCause[]
  showFollowButton: boolean
  postSource?: PostSource
  onPostSuccess?: (data: OnPostSuccessData) => void
  threadgateRecord?: app.bsky.feed.threadgate.Main
  onOpen: () => void
}) {
  /* Above an opened reply, the publisher's post is context for it. */
  const compact = item.depth < 0
  const ax = useAnalytics()
  const showKnownLikers =
    !!post.viewer?.knownLikers?.actors?.length &&
    ax.features.enabled(Features.PostThreadKnownLikersEnable)
  const storyProps = {
    article: story,
    post,
    compact,
    onOpen,
    showFollow: showFollowButton,
    actions: !compact && (
      <ReaderSeamControls
        post={item}
        showDetails={false}
        packedActions
        postSource={postSource}
        onPostSuccess={onPostSuccess}
        threadgateRecord={threadgateRecord}
      />
    ),
    /* Counts already sit on the action buttons; only the faces add anything. */
    stats: !compact && showKnownLikers && (
      <KnownLikers
        post={post}
        feature={Features.PostThreadKnownLikersEnable}
        outerStyle={[a.py_sm]}
      />
    ),
  }

  return (
    <View
      testID={`postThreadItem-by-${post.author.handle}`}
      // @ts-expect-error web only
      dataSet={{
        keyboardNavigationPost: post.uri,
        keyboardNavigationHref: makeProfileLink(
          post.author,
          'post',
          new AtUri(post.uri).rkey,
        ),
      }}
      style={[a.w_full]}>
      <ContentHider modui={contentModeration} ignoreMute>
        <PostAlerts
          post={post}
          modui={item.moderation.ui('contentView')}
          view="expanded"
          includeMute
          style={[a.px_lg, a.pt_md]}
          additionalCauses={additionalPostAlerts}
        />
        {kind === 'article' ? (
          <ArticleStory {...storyProps} />
        ) : (
          <PostStory {...storyProps} />
        )}
      </ContentHider>
      <DebugFieldDisplay subject={post} />
    </View>
  )
}
