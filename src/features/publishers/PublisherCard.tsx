import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {moderateProfile} from '@bsky/sdk/moderation'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {Plural, Trans, useLingui} from '@lingui/react/macro'

import {makeProfileLink} from '#/lib/routes/links'
import {sanitizeHandle} from '#/lib/strings/handles'
import {useMaybeProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {formatCount} from '#/view/com/util/numeric/format'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme, web} from '#/alf'
import {KnownFollowers} from '#/components/KnownFollowers'
import {Link} from '#/components/Link'
import {ProfileBadges} from '#/components/ProfileBadges'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'
import {PublisherFollowButton} from '#/features/publishers/FollowButton'
import {findPublisherByDid} from '#/features/publishers/registry'

/** Cover images are 3:1, like profile banners. */
const COVER_ASPECT_RATIO = 3
const AVATAR_SIZE = 64
/** The byline is compact: avatar beside the name, no cover. */
const BYLINE_AVATAR_SIZE = 48
/** The avatar sits half over the cover image. */
const AVATAR_OVERLAP = AVATAR_SIZE / 2
/** Same hover and press feedback as news cards. */
const HOVER_DIM = 'rgba(0,0,0,0.08)'
const PRESSED_OPACITY = 0.85

/**
 * A publisher's profile as a rich card: avatar, name, handle, verification,
 * Follow, bio, counts and which of your follows follow them. The whole card
 * opens the publisher, like news cards.
 *
 * `framed` is the post page's byline: a "Published by" cell with the avatar
 * beside the name and no cover. Unframed, it fills a cell of the publisher
 * directory's hairline grid, led by the cover image.
 */
export function PublisherCard({
  did,
  framed = false,
  hideFollow = false,
}: {
  did: string
  framed?: boolean
  /** e.g. on your own account. */
  hideFollow?: boolean
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pressed, setPressed] = useState(false)
  const publisher = findPublisherByDid(did)
  const {data} = useProfileQuery({did})
  const profile = useMaybeProfileShadow(data)
  const opts = useModerationOpts()
  const moderation =
    profile && opts ? moderateProfile(profile, opts) : undefined
  const blocked =
    profile?.viewer?.blocking ||
    profile?.viewer?.blockedBy ||
    profile?.viewer?.blockingByList
  const showDetails =
    !!profile && !!moderation && !moderation.ui('profileView').blur && !blocked
  const cover =
    showDetails && !moderation.ui('banner').blur ? profile.banner : undefined
  const name = publisher?.name ?? profile?.displayName ?? profile?.handle ?? did
  const description = new RichTextAPI({
    text: showDetails ? (profile.description ?? '') : '',
  })
  description.detectFacetsWithoutResolution()

  const follow = !hideFollow && profile && opts && (
    <PublisherFollowButton profile={profile} moderationOpts={opts} />
  )
  const avatar = (size: number) => (
    <UserAvatar
      type="user"
      shape="square"
      size={size}
      avatar={moderation ? profile?.avatar : undefined}
      moderation={moderation?.ui('avatar')}
    />
  )
  const identity = (
    <>
      <View style={[a.flex_row, a.align_center, a.gap_xs]}>
        <Text
          emoji
          numberOfLines={1}
          style={[
            a.flex_shrink,
            a.text_lg,
            a.font_semi_bold,
            hovered && {textDecorationLine: 'underline'},
          ]}>
          {name}
        </Text>
        {profile && <ProfileBadges profile={profile} size="sm" />}
      </View>
      {!!profile?.handle && (
        <Text
          numberOfLines={1}
          style={[a.text_sm, t.atoms.text_contrast_medium]}>
          {sanitizeHandle(profile.handle, '@')}
        </Text>
      )}
    </>
  )
  const details = (
    <>
      {!!description.text && (
        /* Like a news card's text, the bio is part of the card's link. */
        <View pointerEvents="none">
          <RichText
            testID="publisherCardDescription"
            value={description}
            numberOfLines={3}
            authorHandle={profile?.handle}
            disableLinks
            style={[a.text_md, a.leading_relaxed]}
          />
        </View>
      )}

      {showDetails && (
        <View
          testID="publisherCardStats"
          pointerEvents="none"
          style={[a.flex_row, a.flex_wrap, a.gap_md]}>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans>
              <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                {formatCount(i18n, profile.followsCount ?? 0)}
              </Text>{' '}
              following
            </Trans>
          </Text>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans>
              <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                {formatCount(i18n, profile.followersCount ?? 0)}
              </Text>{' '}
              <Plural
                value={profile.followersCount ?? 0}
                one="follower"
                other="followers"
              />
            </Trans>
          </Text>
          <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans>
              <Text style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                {formatCount(i18n, profile.postsCount ?? 0)}
              </Text>{' '}
              <Plural
                value={profile.postsCount ?? 0}
                one="post"
                other="posts"
              />
            </Trans>
          </Text>
        </View>
      )}

      {showDetails && opts && (
        /* A row, so the line takes the width it needs before wrapping. */
        <View pointerEvents="box-none" style={[a.flex_row]}>
          <KnownFollowers profile={profile} moderationOpts={opts} />
        </View>
      )}
    </>
  )

  return (
    <View
      testID="publisherCard"
      style={[
        a.relative,
        a.w_full,
        {minWidth: 0},
        framed && [a.border_b, t.atoms.border_contrast_low],
        pressed && {opacity: PRESSED_OPACITY},
        focused &&
          web({
            outlineStyle: 'solid',
            outlineWidth: 2,
            outlineColor: t.palette.primary_500,
            outlineOffset: -2,
          }),
      ]}>
      {/*
       * Like news cards, the whole card opens the publisher. The link lies
       * under the content, which lets clicks through except on its own
       * controls (Follow, known followers).
       */}
      <Link
        testID={publisher ? `publisher-${publisher.id}` : 'publisherCardLink'}
        to={
          publisher
            ? {screen: 'Publisher', params: {publisher: publisher.id}}
            : makeProfileLink({did, handle: profile?.handle ?? did})
        }
        label={name}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={event =>
          /* Mouse clicks focus the link too; only keyboard focus shows a ring. */
          setFocused(
            (
              event as unknown as {
                target?: {matches?: (selector: string) => boolean}
              }
            ).target?.matches?.(':focus-visible') ?? true,
          )
        }
        onBlur={() => setFocused(false)}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        style={[a.absolute, a.inset_0, web({outlineStyle: 'none'})]}>
        <View />
      </Link>

      {framed ? (
        /* The byline on a post page: who published it, compactly. */
        <View pointerEvents="box-none" style={[a.p_lg, a.gap_md]}>
          <View pointerEvents="none">
            <Text
              testID="publisherCardHeading"
              style={[
                a.text_sm,
                a.font_semi_bold,
                t.atoms.text_contrast_medium,
              ]}>
              {l`Published by`}
            </Text>
          </View>
          <View
            pointerEvents="box-none"
            style={[a.flex_row, a.align_center, a.gap_md]}>
            <View pointerEvents="none">{avatar(BYLINE_AVATAR_SIZE)}</View>
            <View pointerEvents="none" style={[a.flex_1, {minWidth: 0}]}>
              {identity}
            </View>
            {follow}
          </View>
          {details}
        </View>
      ) : (
        <>
          {!!cover && (
            <View pointerEvents="none">
              <Image
                testID="publisherCardCover"
                source={{uri: cover}}
                accessibilityIgnoresInvertColors
                contentFit="cover"
                style={[
                  a.w_full,
                  t.atoms.bg_contrast_25,
                  {aspectRatio: COVER_ASPECT_RATIO},
                ]}
              />
              {hovered && (
                <View
                  testID="publisherCardCoverDim"
                  style={[a.absolute, a.inset_0, {backgroundColor: HOVER_DIM}]}
                />
              )}
            </View>
          )}
          <View pointerEvents="box-none" style={[a.gap_md]}>
            <View
              pointerEvents="box-none"
              style={[
                a.flex_row,
                a.align_end,
                a.justify_between,
                a.gap_md,
                cover ? {marginTop: -AVATAR_OVERLAP} : a.pt_xs,
              ]}>
              <View
                pointerEvents="none"
                style={[
                  a.rounded_sm,
                  t.atoms.bg,
                  cover && {padding: 3, marginLeft: a.p_md.padding},
                ]}>
                {avatar(AVATAR_SIZE)}
              </View>
              {follow}
            </View>
            <View pointerEvents="none" style={[a.align_start]}>
              {identity}
            </View>
            {details}
          </View>
        </>
      )}
    </View>
  )
}
