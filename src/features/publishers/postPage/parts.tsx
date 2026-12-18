import {View} from 'react-native'
import {useLingui} from '@lingui/react/macro'

import {makeProfileLink} from '#/lib/routes/links'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {type Shadow} from '#/state/cache/post-shadow'
import {PreviewableUserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useBreakpoints, useTheme} from '#/alf'
import {ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowTopRight_Stroke2_Corner0_Rounded as ArrowTopRight} from '#/components/icons/Arrow'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {type PostArticle} from '#/features/articles/articles'
import {findPublisherByDid} from '#/features/publishers/registry'
import {type app} from '#/lexicons'

/** Reading measure for the headline, byline and text. */
export const STORY_COLUMN_MAX_WIDTH = 680
/**
 * Wide media breaks out of the reading column up to this width, which is also
 * the width the CDN serves preview images at, so they are never upscaled.
 */
export const STORY_HERO_MAX_WIDTH = 1000

/** Headline type size, scaled down for long headlines and compact stories. */
export function useStoryHeadlineSize(length: number, compact = false) {
  const {gtMobile} = useBreakpoints()
  if (compact) return gtMobile ? 26 : 22
  if (length <= 90) return gtMobile ? 44 : 30
  if (length <= 160) return gtMobile ? 36 : 26
  return gtMobile ? 28 : 22
}

/** Headline size inside the article card, scaled down for long headlines. */
export function useCardHeadlineSize(length: number, compact = false) {
  const {gtMobile} = useBreakpoints()
  if (compact) return gtMobile ? 22 : 20
  if (length <= 90) return gtMobile ? 32 : 26
  if (length <= 160) return gtMobile ? 28 : 22
  return gtMobile ? 24 : 20
}

/** Headline type style shared by article and post headlines. */
export function storyHeadlineStyle(size: number) {
  return {
    fontSize: size,
    lineHeight: size * 1.1,
    letterSpacing: -0.012 * size,
  }
}

/**
 * Story media at its width: `wide` breaks out of the reading column (and runs
 * edge to edge on phones, using the story's gutter); `column` stays within it.
 */
export function StoryMedia({
  width,
  gutter = 0,
  children,
}: {
  width: 'wide' | 'column'
  gutter?: number
  children: React.ReactNode
}) {
  const {gtMobile} = useBreakpoints()
  const bleed = width === 'wide' && !gtMobile ? gutter : 0
  return (
    <View
      testID={`storyMedia-${width}`}
      style={[
        a.w_full,
        a.self_center,
        {
          maxWidth:
            width === 'wide' ? STORY_HERO_MAX_WIDTH : STORY_COLUMN_MAX_WIDTH,
        },
        bleed > 0 && {
          width: 'auto',
          alignSelf: 'stretch',
          marginHorizontal: -bleed,
        },
      ]}>
      {children}
    </View>
  )
}

/** The article's source at the top of the card: publisher logo, name and site. */
export function ArticleSource({
  post,
  article,
  domain,
}: {
  post: Shadow<app.bsky.feed.defs.PostView>
  article: PostArticle
  domain?: string
}) {
  const t = useTheme()
  const moderation = article.item.moderation
  const publisher = findPublisherByDid(post.author.did)
  const name =
    publisher?.name ??
    sanitizeDisplayName(
      post.author.displayName || sanitizeHandle(post.author.handle),
      moderation.ui('displayName'),
    )
  /* Only the publisher's avatar and name are links of their own; the rest is part of the card's link. */
  return (
    <View
      testID="articleStorySource"
      pointerEvents="box-none"
      style={[a.flex_row, a.align_center, a.gap_sm]}>
      <PreviewableUserAvatar
        size={20}
        shape="square"
        profile={post.author}
        moderation={moderation.ui('avatar')}
        type={post.author.associated?.labeler ? 'labeler' : 'user'}
      />
      <Link
        to={
          publisher
            ? {screen: 'Publisher', params: {publisher: publisher.id}}
            : makeProfileLink(post.author)
        }
        label={name}
        style={[a.flex_shrink]}>
        <Text emoji numberOfLines={1} style={[a.text_sm, a.font_semi_bold]}>
          {name}
        </Text>
      </Link>
      {!!domain && (
        <View pointerEvents="none" style={[a.flex_shrink]}>
          <Text
            numberOfLines={1}
            style={[a.text_sm, t.atoms.text_contrast_medium]}>
            {domain}
          </Text>
        </View>
      )}
    </View>
  )
}

/**
 * The action row carries its own padding around the icons (13px above, 9px
 * below, and the buttons' hit areas at the sides). These offsets cancel it, so
 * the icons line up with the text edges and sit the same distance from the
 * content as the View on Mu Social button does in the original post.
 */
const ACTIONS_OPTICAL_ALIGNMENT = {
  marginTop: -13,
  marginBottom: -9,
  marginLeft: 2,
  marginRight: -5,
}

/** The post's actions inside a story, under the content above. */
export function StoryActions({
  testID,
  children,
}: {
  testID: string
  children: React.ReactNode
}) {
  return (
    <View testID={testID} style={[ACTIONS_OPTICAL_ALIGNMENT]}>
      {children}
    </View>
  )
}

/** Opens the full article on the publisher's site. */
export function ReadArticleButton({
  url,
  domain,
  onOpen,
}: {
  url: string
  domain?: string
  onOpen?: () => void
}) {
  const {t: l} = useLingui()
  return (
    <Link
      testID="articleStoryReadArticle"
      to={url}
      label={domain ? l`Read article on ${domain}` : l`Read article`}
      onPress={onOpen}
      color="primary"
      variant="solid"
      size="small"
      style={[a.self_start]}>
      <ButtonText>{l`Read article`}</ButtonText>
      <ButtonIcon icon={ArrowTopRight} position="right" />
    </Link>
  )
}
