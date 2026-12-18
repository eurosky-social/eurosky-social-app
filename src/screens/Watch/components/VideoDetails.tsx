import {View} from 'react-native'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenComposer} from '#/lib/hooks/useOpenComposer'
import {useGetTimeAgo} from '#/lib/hooks/useTimeAgo'
import {makeProfileLink} from '#/lib/routes/links'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {type Shadow} from '#/state/cache/types'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {formatCount} from '#/view/com/util/numeric/format'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {Link} from '#/components/Link'
import {useNewsSurfaces} from '#/components/news/surfaces'
import {PostControls} from '#/components/PostControls'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {splitVideoText} from '#/features/watch/videoPage'
import {type app} from '#/lexicons'

/**
 * Under the player, as on YouTube: the title, the publication with its
 * Follow button and the post's actions, then a panel with when it was
 * posted and the rest of the post. Set like a story page: a large bold
 * headline and plain meta lines.
 */
export function VideoDetails({
  post,
}: {
  post: Shadow<app.bsky.feed.defs.PostView>
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const {gtMobile} = useBreakpoints()
  const surfaces = useNewsSurfaces()
  const timeAgo = useGetTimeAgo()
  const moderationOpts = useModerationOpts()
  const {openComposer} = useOpenComposer()
  const {data: profile} = useProfileQuery({did: post.author.did})
  const record = post.record as app.bsky.feed.post.Main
  const text = splitVideoText(record.text ?? '')
  const name = sanitizeDisplayName(
    post.author.displayName || post.author.handle,
  )
  const description = new RichTextAPI({
    text: record.text ?? '',
    facets: record.facets,
  }).delete(0, text.descriptionStart)
  const posted = i18n.date(new Date(post.indexedAt), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const controls = (
    <PostControls
      post={post}
      record={record}
      richText={
        new RichTextAPI({text: record.text ?? '', facets: record.facets})
      }
      onPressReply={() =>
        openComposer({
          replyTo: {
            uri: post.uri,
            cid: post.cid,
            text: record.text ?? '',
            author: post.author,
            embed: post.embed,
            langs: record.langs,
          },
          logContext: 'PostReply',
        })
      }
      logContext="PostThreadItem"
    />
  )

  return (
    <View testID="watchVideoDetails" style={[a.gap_lg]}>
      <View style={[a.gap_sm]}>
        {text.kicker && (
          <Text
            emoji
            style={[
              a.text_md,
              a.font_semi_bold,
              a.leading_snug,
              t.atoms.text_contrast_medium,
            ]}>
            {text.kicker}
          </Text>
        )}
        <Text
          emoji
          accessibilityRole="header"
          style={[
            gtMobile ? a.text_3xl : a.text_2xl,
            a.font_bold,
            a.leading_tight,
            t.atoms.text,
          ]}>
          {text.title || name}
        </Text>
      </View>

      <View
        style={[
          gtMobile ? [a.flex_row, a.align_center, a.justify_between] : a.gap_md,
          a.gap_lg,
        ]}>
        <View style={[a.flex_row, a.align_center, a.gap_md, a.flex_shrink]}>
          <Link
            to={makeProfileLink(post.author)}
            label={name}
            style={[a.flex_row, a.align_center, a.gap_md, a.flex_shrink]}>
            <UserAvatar
              type="user"
              size={44}
              avatar={post.author.avatar}
              hideLiveBadge
            />
            <View style={[a.flex_shrink]}>
              <Text
                emoji
                numberOfLines={1}
                style={[a.text_md, a.font_bold, t.atoms.text]}>
                {name}
              </Text>
              {profile?.followersCount != null && (
                <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
                  <Trans>
                    {formatCount(i18n, profile.followersCount)} followers
                  </Trans>
                </Text>
              )}
            </View>
          </Link>
          {moderationOpts && (
            <PublisherFollowButton
              profile={profile ?? post.author}
              moderationOpts={moderationOpts}
            />
          )}
        </View>
        <View style={[gtMobile && {minWidth: 320}]}>{controls}</View>
      </View>

      <View
        style={[
          a.gap_sm,
          a.p_lg,
          a.rounded_md,
          {backgroundColor: surfaces.card},
        ]}>
        <Text style={[a.text_sm, a.font_bold, t.atoms.text]}>
          {l({
            message: `${timeAgo(post.indexedAt, Date.now())} ago · ${posted}`,
            comment: 'When a video was posted, e.g. 18h ago · 15 December 2026',
          })}
        </Text>
        {text.description ? (
          <RichText
            value={description}
            style={[a.text_md, a.leading_snug, t.atoms.text]}
          />
        ) : null}
      </View>
    </View>
  )
}
