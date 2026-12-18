import {Pressable, View} from 'react-native'
import {AtUri} from '@atproto/syntax'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'
import {useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {makeProfileLink} from '#/lib/routes/links'
import {niceDate} from '#/lib/strings/time'
import {toShareUrl} from '#/lib/strings/url-helpers'
import {type Shadow} from '#/state/cache/post-shadow'
import {atoms as a, useTheme, web} from '#/alf'
import {Button, ButtonText} from '#/components/Button'
import {BrandLogo} from '#/components/icons/BrandLogo'
import {TranslatedPost} from '#/components/Post/Translated'
import {PostEditedIndicator} from '#/components/PostEditedIndicator'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'
import {type PostArticle} from '#/features/articles/articles'
import {type app} from '#/lexicons'

/** The Mu Social logo in the box's corner, a little larger than icon size. */
const LOGO_SIZE = 32

/**
 * The publisher's original post, as its own cell laid out like a social post:
 * a heading saying where it was posted with the linked timestamp opposite,
 * its text and anything it embeds, then a button that opens it on Mu Social,
 * with the Mu Social logo in the opposite corner.
 */
export function OriginalPost({
  article,
  post,
  showText = true,
  children,
}: {
  article: PostArticle
  post: Shadow<app.bsky.feed.defs.PostView>
  /** Off where the page already shows the post's text, e.g. as its headline. */
  showText?: boolean
  /** What the post embeds, such as a quoted post. */
  children?: React.ReactNode
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const openLink = useOpenLink()
  const {record} = article.item
  const text = showText ? record.text.trim() : ''
  const socialUrl = toShareUrl(
    makeProfileLink(post.author, 'post', new AtUri(post.uri).rkey),
  )

  const timestamp = niceDate(i18n, post.indexedAt, 'dot separated')
  /* Mu Social is a separate site, so its links open outside the app */
  const openOnSocial = () => openLink(socialUrl)

  return (
    <View
      testID="originalPost"
      style={[
        a.w_full,
        a.p_lg,
        a.gap_md,
        a.border_b,
        t.atoms.border_contrast_low,
      ]}>
      <View
        testID="originalPostHeader"
        style={[a.flex_row, a.align_center, a.justify_between, a.gap_md]}>
        <Text
          testID="originalPostHeading"
          style={[
            a.flex_shrink,
            a.text_sm,
            a.font_semi_bold,
            t.atoms.text_contrast_medium,
          ]}>
          {l`Posted to Mu Social`}
        </Text>
        <View style={[a.flex_row, a.align_center, a.gap_xs]}>
          <Button
            testID="originalPostTimestamp"
            label={timestamp}
            role="link"
            accessibilityRole="link"
            onPress={openOnSocial}>
            {({hovered}) => (
              <Text
                numberOfLines={1}
                style={[
                  a.text_sm,
                  t.atoms.text_contrast_medium,
                  hovered && {textDecorationLine: 'underline'},
                ]}>
                {timestamp}
              </Text>
            )}
          </Button>
          <PostEditedIndicator record={record} size="sm" />
        </View>
      </View>
      {!!text && (
        <View testID="originalPostText" style={[a.gap_sm]}>
          <RichText
            enableTags
            enableCode
            selectable
            value={new RichTextAPI({text: record.text, facets: record.facets})}
            authorHandle={post.author.handle}
            shouldProxyLinks
            style={[a.text_md, a.leading_relaxed]}
          />
          <TranslatedPost post={post} postTextStyle={[a.text_md]} />
        </View>
      )}
      {children}
      <View
        testID="originalPostFooter"
        style={[a.flex_row, a.align_center, a.justify_between, a.gap_md]}>
        <Button
          testID="originalPostViewOnSocial"
          label={l`View this post on Mu Social`}
          role="link"
          accessibilityRole="link"
          onPress={openOnSocial}
          color="secondary"
          variant="solid"
          size="small">
          <ButtonText>{l`View on Mu Social`}</ButtonText>
        </Button>
        {/*
         * The logo opens the post too. The button beside it does the same for
         * keyboards and screen readers, so the logo stays out of their way.
         */}
        <Pressable
          testID="originalPostLogo"
          role="link"
          accessibilityRole="link"
          onPress={openOnSocial}
          tabIndex={-1}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[web({cursor: 'pointer'})]}>
          <BrandLogo
            variant="mark"
            product="social"
            size={LOGO_SIZE}
            fill={t.atoms.text.color}
          />
        </Pressable>
      </View>
    </View>
  )
}
