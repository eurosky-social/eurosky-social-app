import {Pressable, View} from 'react-native'
import {moderatePost, type ModerationDecision} from '@bsky/sdk/moderation'
import {Plural, Trans, useLingui} from '@lingui/react/macro'

import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {postUriToRelativePath} from '#/lib/strings/url-helpers'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useRequireAuth} from '#/state/session'
import {PreviewableUserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Bubble_Stroke2_Corner2_Rounded as BubbleIcon} from '#/components/icons/Bubble'
import {Heart2_Stroke2_Corner0_Rounded as HeartIcon} from '#/components/icons/Heart2'
import {Play_Filled_Corner0_Rounded as PlayIcon} from '#/components/icons/Play'
import {Repost_Stroke2_Corner2_Rounded as RepostIcon} from '#/components/icons/Repost'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {ContentHider} from '#/components/moderation/ContentHider'
import {PostAlerts} from '#/components/moderation/PostAlerts'
import {Text} from '#/components/Typography'
import {MomentStrip} from '#/features/mediaTime/components/MomentStrip'
import {groupIntoMoments, isMoment} from '#/features/mediaTime/moments'
import {formatMediaTime} from '#/features/mediaTime/record'
import {
  usePlaybackDuration,
  usePlaybackSecond,
} from '#/features/mediaTime/usePlaybackSecond'
import {playingMoment} from '#/features/mediaTime/watching'
import {app} from '#/lexicons'
import * as bsky from '#/types/bsky'
import {playTrackAt} from '../player/store'
import {type PodcastTrack} from '../types'
import {type EpisodeComment, timedComments} from './comments'
import {episodeUrl} from './episodeLink'
import {useEpisodeComments} from './useEpisodeComments'

/** The time link a comment's text ends with; the row shows the time itself. */
const TRAILING_TIME_LINK = /\s*▶︎?\s*\d+(?::\d{2}){1,2}\s*$/

/**
 * An episode's comments, under the episode on its page: where along the
 * episode people commented, a field to add a comment at the second being
 * listened to, and the comments, those linked to a second in the order of
 * the episode and gathered into moments where they pile up.
 *
 * The comments are posts from anywhere in the network that link to the
 * episode (`useEpisodeComments`). The strip and the grouping into moments
 * are the ones built for video posts (`#/features/mediaTime`).
 */
export function EpisodeComments({
  track,
  startSeconds,
}: {
  track: PodcastTrack
  /** The second the page was opened at, from a comment's time link. */
  startSeconds: number | undefined
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const moderationOpts = useModerationOpts()
  const url = episodeUrl(track.feedUrl, track.id)
  const {comments, loading, partial} = useEpisodeComments({
    feedUrl: track.feedUrl,
    episodeId: track.id,
  })
  const playing = usePlaybackSecond(url)
  const duration = usePlaybackDuration(url) ?? track.duration

  // The search does not apply the reader's moderation settings for us.
  const visible = moderationOpts
    ? comments.flatMap(comment => {
        const moderation = moderatePost(comment.post, moderationOpts)
        return moderation.ui('contentList').filter
          ? []
          : [{...comment, moderation}]
      })
    : []
  const byUri = new Map<string, (typeof visible)[number]>(
    visible.map(comment => [comment.post.uri, comment]),
  )
  const moments = groupIntoMoments(timedComments(visible))
  const whole = visible.filter(comment => comment.seconds === undefined)
  const play = (seconds: number) => playTrackAt(track, seconds)

  return (
    <View style={[a.border_t, t.atoms.border_contrast_low]}>
      {moments.length > 0 && (
        <View style={[a.px_lg, a.pt_lg]}>
          <MomentStrip
            moments={moments}
            current={playingMoment(moments, playing)}
            duration={duration}
            playing={playing}
            onPressSecond={play}
          />
        </View>
      )}

      <View style={[a.px_lg, a.py_md]}>
        <CommentField
          url={url}
          seconds={playing ?? startSeconds}
          first={visible.length === 0}
        />
      </View>

      {loading || !moderationOpts ? (
        <View style={[a.align_center, a.py_2xl]}>
          <Loader size="lg" />
        </View>
      ) : visible.length === 0 ? (
        <Text
          style={[
            a.text_md,
            a.leading_snug,
            a.px_lg,
            a.pb_xl,
            t.atoms.text_contrast_medium,
          ]}>
          <Trans>
            Nobody has commented on this episode yet. A comment is a public post
            from your account with a link to this episode, and to the second you
            are listening to.
          </Trans>
        </Text>
      ) : (
        <>
          {moments.length > 0 && (
            <Section title={l`Along the episode`}>
              {moments.map(moment => (
                <View key={moment.startSeconds}>
                  {isMoment(moment) && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={l`Play from ${formatMediaTime(
                        moment.startSeconds,
                      )}`}
                      accessibilityHint=""
                      onPress={() => play(moment.startSeconds)}
                      style={[
                        a.flex_row,
                        a.align_center,
                        a.gap_sm,
                        a.px_lg,
                        a.py_sm,
                        t.atoms.bg_contrast_25,
                      ]}>
                      <PlayIcon size="xs" fill={t.palette.primary_500} />
                      <Text
                        style={[
                          a.text_sm,
                          a.font_bold,
                          {fontVariant: ['tabular-nums']},
                        ]}>
                        {formatMediaTime(moment.startSeconds)}
                        {' – '}
                        {formatMediaTime(moment.endSeconds)}
                      </Text>
                      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                        <Plural
                          value={moment.count}
                          one="# comment"
                          other="# comments"
                        />
                      </Text>
                    </Pressable>
                  )}
                  {moment.comments.map(({uri}) => {
                    const comment = byUri.get(uri)
                    return comment ? (
                      <CommentRow
                        key={uri}
                        comment={comment}
                        moderation={comment.moderation}
                        onPlay={play}
                      />
                    ) : null
                  })}
                </View>
              ))}
            </Section>
          )}
          {whole.length > 0 && (
            <Section title={l`On the whole episode`}>
              {whole.map(comment => (
                <CommentRow
                  key={comment.post.uri}
                  comment={comment}
                  moderation={comment.moderation}
                  onPlay={play}
                />
              ))}
            </Section>
          )}
          {partial && (
            <Text
              style={[a.text_sm, a.px_lg, a.py_md, t.atoms.text_contrast_low]}>
              <Trans>Only the newest comments are shown.</Trans>
            </Text>
          )}
        </>
      )}
    </View>
  )
}

function Section({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.border_t, t.atoms.border_contrast_low]}>
      <Text
        style={[
          a.text_sm,
          a.font_bold,
          a.px_lg,
          a.pt_md,
          a.pb_sm,
          t.atoms.text_contrast_medium,
        ]}>
        {title}
      </Text>
      {children}
    </View>
  )
}

/**
 * "at 12:41 · Add a comment…": opens the composer on a new post with the
 * episode's link card, linked to the second being listened to. Before the
 * episode has been played here there is no second, and the post is about
 * the whole episode.
 */
function CommentField({
  url,
  seconds,
  first,
}: {
  url: string
  seconds: number | undefined
  first: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const requireAuth = useRequireAuth()
  const {openComposer} = useOpenComposer()
  const time = seconds !== undefined && seconds > 0 ? seconds : undefined
  const shown = time === undefined ? undefined : formatMediaTime(time)

  return (
    <Pressable
      testID="podcastAddComment"
      accessibilityRole="button"
      accessibilityLabel={
        shown ? l`Add a comment at ${shown}` : l`Add a comment on this episode`
      }
      accessibilityHint=""
      onPress={() =>
        requireAuth(() =>
          openComposer({
            externalUri: url,
            mediaTime: time,
            logContext: 'Other',
          }),
        )
      }
      style={[
        a.flex_row,
        a.align_center,
        a.gap_sm,
        a.rounded_full,
        a.border,
        t.atoms.bg_contrast_25,
        t.atoms.border_contrast_low,
        {height: 44, paddingHorizontal: 6},
      ]}>
      {shown ? (
        <View
          style={[
            a.rounded_full,
            a.justify_center,
            {
              height: 32,
              paddingHorizontal: 10,
              backgroundColor: t.palette.primary_50,
            },
          ]}>
          <Text
            style={[
              a.text_xs,
              a.font_bold,
              {color: t.palette.primary_600, fontVariant: ['tabular-nums']},
            ]}>
            <Trans comment="Before a comment field: the second of the episode the comment will be linked to, e.g. at 12:41">
              at {shown}
            </Trans>
          </Text>
        </View>
      ) : (
        <View style={[a.pl_sm]}>
          <BubbleIcon size="sm" fill={t.atoms.text_contrast_medium.color} />
        </View>
      )}
      <Text
        style={[a.text_md, a.flex_shrink, t.atoms.text_contrast_medium]}
        numberOfLines={1}>
        {first ? (
          <Trans>Be the first to comment…</Trans>
        ) : (
          <Trans>Add a comment…</Trans>
        )}
      </Text>
    </Pressable>
  )
}

function CommentRow({
  comment,
  moderation,
  onPlay,
}: {
  comment: EpisodeComment
  moderation: ModerationDecision
  onPlay: (seconds: number) => void
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {post, seconds} = comment
  const author = post.author
  const record = bsky.isType(app.bsky.feed.post, post.record)
    ? post.record
    : undefined
  const text = (record?.text ?? '').replace(TRAILING_TIME_LINK, '').trim()
  const path = postUriToRelativePath(post.uri, {handle: author.handle})
  const contentModui = moderation.ui('contentView')
  const displayName = sanitizeDisplayName(
    author.displayName || sanitizeHandle(author.handle),
    moderation.ui('displayName'),
  )
  const time = seconds === undefined ? undefined : formatMediaTime(seconds)
  const stats: [React.ComponentType<{size?: 'xs'; fill?: string}>, number][] = [
    [RepostIcon, post.repostCount ?? 0],
    [HeartIcon, post.likeCount ?? 0],
    [BubbleIcon, post.replyCount ?? 0],
  ]

  const body = (
    <View style={[a.flex_1, a.gap_2xs]}>
      <Text emoji numberOfLines={1} style={[a.text_sm, a.font_bold]}>
        {displayName}
      </Text>
      <ContentHider modui={contentModui} childContainerStyle={[a.gap_2xs]}>
        <PostAlerts modui={contentModui} />
        {!!text && (
          <Text
            emoji
            style={[a.text_md, a.leading_snug, t.atoms.text_contrast_high]}>
            {text}
          </Text>
        )}
        {stats.some(([, value]) => value > 0) && (
          <View style={[a.flex_row, a.gap_md, a.pt_2xs]}>
            {stats.map(([Icon, value], i) =>
              value > 0 ? (
                <View key={i} style={[a.flex_row, a.align_center, a.gap_xs]}>
                  <Icon size="xs" fill={t.atoms.text_contrast_low.color} />
                  <Text style={[a.text_xs, t.atoms.text_contrast_low]}>
                    {i18n.number(value)}
                  </Text>
                </View>
              ) : null,
            )}
          </View>
        )}
      </ContentHider>
    </View>
  )

  return (
    <View style={[a.flex_row, a.gap_sm, a.px_lg, a.py_md]}>
      <PreviewableUserAvatar
        profile={author}
        moderation={moderation.ui('avatar')}
        size={32}
      />
      {path ? (
        <Link
          to={path}
          label={
            contentModui.blurs.length ? author.handle : text || author.handle
          }
          style={[a.flex_1, a.flex_col]}>
          {body}
        </Link>
      ) : (
        body
      )}
      {time !== undefined && seconds !== undefined && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={l`Play from ${time}`}
          accessibilityHint=""
          onPress={() => onPlay(seconds)}
          style={[
            a.flex_row,
            a.align_center,
            a.gap_xs,
            a.rounded_full,
            a.self_start,
            {
              height: 28,
              paddingHorizontal: 10,
              backgroundColor: t.palette.primary_50,
            },
          ]}>
          <PlayIcon size="xs" fill={t.palette.primary_600} />
          <Text
            style={[
              a.text_xs,
              a.font_bold,
              {color: t.palette.primary_600, fontVariant: ['tabular-nums']},
            ]}>
            {time}
          </Text>
        </Pressable>
      )}
    </View>
  )
}
