import {useState} from 'react'
import {ActivityIndicator, View} from 'react-native'
import {moderatePost} from '@bsky/sdk/moderation'
import {Trans, useLingui} from '@lingui/react/macro'

import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {Post} from '#/view/com/post/Post'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {Section} from '#/components/news/section'
import {VideoCard} from '#/components/news/VideoCard'
import {Text} from '#/components/Typography'
import {useNewsLanguages} from '#/features/newsPreferences/languages'
import {usePublisherRegistry} from '#/features/publishers/registry'
import {type app} from '#/lexicons'
import {hasVideo, tierPosts, toVideoCardData} from '../conversation'
import {isReadablePost} from '../language'
import {useStoryPostsQuery} from '../queries'

/**
 * Posts each tier shows before "Show more": fewer on phones, where the
 * conversation sits above the coverage.
 */
const POSTS_SHOWN = 5
const POSTS_SHOWN_PHONE = 2
/** A short's width as a share of a video card's. */

/**
 * The posts moderation lets through for lists: anything the reader's
 * settings filter out of feeds stays out here too.
 */
function useVisiblePosts(posts: app.bsky.feed.defs.PostView[] | undefined) {
  const moderationOpts = useModerationOpts()
  if (!posts || !moderationOpts) return undefined
  return posts.filter(
    post => !moderatePost(post, moderationOpts).ui('contentList').filter,
  )
}

/** A conversation section's heading: white space, no rule. */
function ConversationHeading({title}: {title: string}) {
  const t = useTheme()
  return (
    <Text
      accessibilityRole="header"
      style={[a.pt_md, a.text_lg, a.font_bold, a.leading_snug, t.atoms.text]}>
      {title}
    </Text>
  )
}

/**
 * "Conversation": the posts the news service matched by a
 * link, looked up on Bluesky, shown with the app's own post component, so
 * moderation, likes, reposts, replies and inline video all work as anywhere
 * else. `pinnedUri` puts one post first under its own label (the
 * publisher's own post, on the article page).
 */
export function StoryConversation({
  uris,
  publishers,
  pinnedUri,
  header,
}: {
  uris: string[]
  /** The Bluesky accounts of the outlets covering it. */
  publishers: ReadonlySet<string>
  pinnedUri?: string | null
  /** Shown above the heading. */
  header?: React.ReactNode
}) {
  const {t: l} = useLingui()
  const ordered = pinnedUri
    ? [pinnedUri, ...uris.filter(uri => uri !== pinnedUri)]
    : uris
  const query = useStoryPostsQuery({uris: ordered})
  const languages = useNewsLanguages()
  /* Every publication's account, not only the outlets covering this story. */
  const registry = usePublisherRegistry()
  const publications = new Set([
    ...publishers,
    ...registry.publishers.map(p => p.did),
  ])
  /*
   * Only posts in the reader's languages. Untagged posts are left out too:
   * nothing says the reader can read them.
   */
  const posts = useVisiblePosts(query.data)?.filter(post =>
    isReadablePost(post, languages),
  )
  return (
    <ConversationList
      posts={posts}
      loading={
        ordered.length > 0 && (query.isLoading || (!!query.data && !posts))
      }
      failed={query.isError}
      onRetry={() => void query.refetch()}
      publishers={publications}
      pinnedUri={pinnedUri}
      header={header}
      title={l({
        message: 'Join the conversation',
        context: 'heading: Bluesky posts about a news story',
      })}
      emptyText={
        query.data?.length ? (
          <Trans>No one has posted about this in your languages yet.</Trans>
        ) : undefined
      }
    />
  )
}

/**
 * The conversation's look, from posts already looked up and moderated: the
 * pinned post first, then people you follow, The Atmosphere (everyone else)
 * and publishers, each with its own "Show more".
 */
export function ConversationList({
  posts,
  publishers = new Set(),
  loading = false,
  failed = false,
  onRetry,
  pinnedUri,
  header,
  emptyText,
  title,
}: {
  posts: app.bsky.feed.defs.PostView[] | undefined
  publishers?: ReadonlySet<string>
  loading?: boolean
  failed?: boolean
  onRetry?: () => void
  pinnedUri?: string | null
  header?: React.ReactNode
  /** Said when there are no posts; by default, that none link here yet. */
  emptyText?: React.ReactNode
  /** The heading; by default, Conversation. */
  title?: string
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const all = posts ?? []
  const pinned = all.find(post => post.uri === pinnedUri)
  const tiers = tierPosts(
    all.filter(post => post !== pinned),
    publishers,
  )
  const shown =
    (pinned ? 1 : 0) + tiers.network.length + tiers.atmosphere.length
  return (
    <View testID="storyConversation" style={[a.gap_md]}>
      {header}
      <ConversationHeading
        title={
          title ??
          l({
            message: 'Conversation',
            context: 'heading: Bluesky posts about a news story',
          })
        }
      />
      {loading ? (
        <View style={[a.py_xl, a.align_center]}>
          <ActivityIndicator />
        </View>
      ) : failed ? (
        <View style={[a.gap_sm, a.align_start]}>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans>The posts couldn’t be loaded.</Trans>
          </Text>
          {onRetry && (
            <Button
              label={l`Try again`}
              color="secondary"
              size="small"
              onPress={onRetry}>
              <ButtonText>
                <Trans>Try again</Trans>
              </ButtonText>
            </Button>
          )}
        </View>
      ) : shown === 0 ? (
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {emptyText ?? (
            <Trans>No one on Bluesky has linked to this coverage yet.</Trans>
          )}
        </Text>
      ) : (
        <View style={[a.gap_lg]}>
          {pinned && (
            <ConversationTier
              testID="conversationPinned"
              title={l`From the publisher`}
              posts={[pinned]}
            />
          )}
          <ConversationTier
            testID="conversationNetwork"
            title={l({
              message: 'In your network',
              context:
                'conversation tier: posts by accounts the reader follows, publications left out',
            })}
            posts={tiers.network}
          />
          <ConversationTier
            testID="conversationAtmosphere"
            title={l({
              message: 'Across the Atmosphere',
              context:
                'conversation tier: posts by everyone else on Bluesky and the open social web',
            })}
            posts={tiers.atmosphere}
          />
        </View>
      )}
    </View>
  )
}

/**
 * One tier: a small label with its count, then its posts, the first few
 * until "Show more". Nothing when it has none.
 */
function ConversationTier({
  title,
  posts,
  testID,
}: {
  title: string
  posts: app.bsky.feed.defs.PostView[]
  testID: string
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {gtTablet} = useBreakpoints()
  const [expanded, setExpanded] = useState(false)
  if (posts.length === 0) return null
  const limit = gtTablet ? POSTS_SHOWN : POSTS_SHOWN_PHONE
  const shown = expanded ? posts : posts.slice(0, limit)
  return (
    <View testID={testID}>
      <Text
        style={[
          a.text_xs,
          a.font_semi_bold,
          t.atoms.text_contrast_medium,
          {letterSpacing: 0.6, textTransform: 'uppercase'},
        ]}>
        {title}
        {' · '}
        {i18n.number(posts.length)}
      </Text>
      {shown.map((post, index) => (
        <Post key={post.uri} post={post} hideTopBorder={index === 0} />
      ))}
      {!expanded && posts.length > limit && (
        <Button
          label={l`Show all ${posts.length} posts: ${title}`}
          color="secondary"
          size="small"
          style={[a.self_start, a.mt_sm]}
          onPress={() => setExpanded(true)}>
          <ButtonText>
            <Trans>Show more</Trans>
          </ButtonText>
        </Button>
      )}
    </View>
  )
}

/**
 * "Video": the conversation's posts that carry a video, side by side,
 * playing in place. Nothing at all when there are none.
 */
export function StoryVideos({uris}: {uris: string[]}) {
  const query = useStoryPostsQuery({uris})
  const languages = useNewsLanguages()
  const posts = useVisiblePosts(query.data)
  /*
   * The post's language is a loose guide for a video: one tagged in other
   * languages is skipped, an untagged one stays, since a video often needs
   * no words.
   */
  return (
    <VideoRow
      posts={
        posts?.filter(
          post =>
            hasVideo(post) && isReadablePost(post, languages, {untagged: true}),
        ) ?? []
      }
    />
  )
}

/**
 * Video posts as video cards in a grid, with vertical shorts in their own
 * narrower grid below so every card in a row shares a height.
 */
export function VideoRow({posts}: {posts: app.bsky.feed.defs.PostView[]}) {
  const {t: l} = useLingui()
  const all = posts.flatMap(post => toVideoCardData(post) ?? [])
  const videos = all.filter(video => video.kind !== 'short')
  const shorts = all.filter(video => video.kind === 'short')
  const title = l({
    message: 'Video',
    context: 'story page section: videos from posts',
  })
  return (
    <>
      <Section
        testID="storyVideos"
        title={title}
        titleSize="label"
        layout="grid"
        items={videos}
        keyExtractor={video => video.key}
        hasPicture={() => true}
        renderItem={video => <VideoCard video={video} />}
      />
      <Section
        testID="storyShorts"
        title={videos.length ? undefined : title}
        titleSize="label"
        layout="coverRow"
        coverSize="medium"
        items={shorts}
        keyExtractor={video => video.key}
        hasPicture={() => true}
        renderItem={video => <VideoCard video={video} />}
      />
    </>
  )
}
