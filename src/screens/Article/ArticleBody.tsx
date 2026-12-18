import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'

import {useOpenLink} from '#/lib/hooks/useOpenLink'
import {atoms as a, useBreakpoints, useTheme, web} from '#/alf'
import {Button, ButtonIcon, ButtonText} from '#/components/Button'
import {ArrowTopRight_Stroke2_Corner0_Rounded as ExternalIcon} from '#/components/icons/Arrow'
import {LinkCard} from '#/components/news/LinkCard'
import {OutletAvatarsProvider} from '#/components/news/OutletLogo'
import {
  Section,
  SectionHeading,
  SectionListPanel,
} from '#/components/news/section'
import {StoryCard} from '#/components/news/StoryCard'
import {Text} from '#/components/Typography'
import {type ArticlePageModel} from '#/features/stories/articlePage'
import {toLinkCardData} from '#/features/stories/card'
import {ShareButton} from '#/features/stories/components/ShareButton'
import {articleHref, storyHref} from '#/features/stories/links'

/** Width of the conversation column beside the article on wide screens. */
const ASIDE_WIDTH = 380
/** The main column's widest. */
const MAIN_MAX_WIDTH = 920

/**
 * The article page's content: the article, the story it is part of, other
 * outlets' versions, and `aside` (its conversation) beside it on wide screens
 * or after the header on phones.
 */
export function ArticleBody({
  page,
  aside,
}: {
  page: ArticlePageModel
  aside?: React.ReactNode
}) {
  const {gtTablet} = useBreakpoints()
  const main = (
    <>
      <ArticleHeader page={page} />
      {page.story && <PartOfStory story={page.story} />}
      {!gtTablet && aside}
      <OtherVersions page={page} />
    </>
  )
  return (
    <OutletAvatarsProvider articles={page.otherVersions}>
      {gtTablet ? (
        <View style={[a.flex_row, a.align_start, a.gap_3xl]}>
          <View style={[a.flex_1, a.gap_3xl, {maxWidth: MAIN_MAX_WIDTH}]}>
            {main}
          </View>
          {aside && (
            <View
              style={[
                {width: ASIDE_WIDTH},
                web({position: 'sticky', top: 16}),
              ]}>
              {aside}
            </View>
          )}
        </View>
      ) : (
        <View style={[a.gap_3xl]}>{main}</View>
      )}
    </OutletAvatarsProvider>
  )
}

/** Picture, outlet, headline, summary, time, and "Read on <outlet>". */
function ArticleHeader({page}: {page: ArticlePageModel}) {
  const t = useTheme()
  const {gtMobile} = useBreakpoints()
  const {t: l, i18n} = useLingui()
  const openLink = useOpenLink()
  const outlet = page.outletName
  return (
    <View testID="articleHeader" style={[a.gap_lg]}>
      {outlet && (
        <Text
          emoji
          style={[
            a.text_sm,
            a.font_semi_bold,
            t.atoms.text_contrast_high,
            {letterSpacing: 0.8, textTransform: 'uppercase'},
          ]}>
          {outlet}
        </Text>
      )}
      <Text
        emoji
        accessibilityRole="header"
        style={[
          gtMobile ? a.text_5xl : a.text_3xl,
          a.font_bold,
          a.leading_tight,
          t.atoms.text,
        ]}>
        {page.title}
      </Text>
      {page.publishedAt && (
        <Text style={[a.text_md, t.atoms.text_contrast_medium]}>
          {i18n.date(new Date(page.publishedAt), {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </Text>
      )}
      {page.imageUrl && (
        <View
          style={[
            a.w_full,
            a.rounded_sm,
            a.overflow_hidden,
            t.atoms.bg_contrast_50,
            {aspectRatio: 16 / 9},
          ]}>
          <Image
            source={{uri: page.imageUrl}}
            style={[a.flex_1]}
            contentFit="cover"
            accessibilityIgnoresInvertColors
            accessible={false}
            aria-hidden
          />
        </View>
      )}
      {page.summary && (
        <Text
          emoji
          style={[
            gtMobile ? a.text_xl : a.text_lg,
            a.leading_snug,
            t.atoms.text,
            {maxWidth: 760},
          ]}>
          {page.summary}
        </Text>
      )}
      <View style={[a.flex_row, a.flex_wrap, a.align_center, a.gap_md]}>
        <Button
          testID="articleReadOn"
          label={
            outlet
              ? l`Read the article on ${outlet}`
              : l`Read the article on its site`
          }
          color="primary"
          size="large"
          style={[a.self_start]}
          onPress={() => openLink(page.uri)}>
          <ButtonText>
            {outlet ? (
              <Trans>Read on {outlet}</Trans>
            ) : (
              <Trans>Read the article</Trans>
            )}
          </ButtonText>
          <ButtonIcon icon={ExternalIcon} />
        </Button>
        <ShareButton
          kind="article"
          href={articleHref(page.uri)}
          title={page.title}
        />
      </View>
    </View>
  )
}

/** The story the article is part of, as a list card to its story page. */
function PartOfStory({story}: {story: {key: string; headline: string}}) {
  const {t: l} = useLingui()
  return (
    <View testID="articleStory">
      <SectionHeading
        titleSize="label"
        title={l({
          message: 'Part of the story',
          context: 'the story a news article belongs to',
        })}
      />
      <SectionListPanel>
        <StoryCard
          size="list"
          story={{
            key: story.key,
            href: storyHref(story.key),
            headline: story.headline,
            imageUrl: null,
            outlet: null,
            outlets: 0,
            countries: 0,
            mentions: 0,
            theme: null,
            lastSeen: null,
            outletNames: [],
            moreOutlets: 0,
            siblings: [],
          }}
        />
      </SectionListPanel>
    </View>
  )
}

/** A few articles from the same event by other outlets. */
function OtherVersions({page}: {page: ArticlePageModel}) {
  const {t: l} = useLingui()
  if (page.otherVersions.length === 0) return null
  return (
    <Section
      testID="articleOtherVersions"
      title={l({
        message: 'Other outlets’ versions',
        context: 'article page: the same news by other outlets',
      })}
      layout="list"
      items={page.otherVersions}
      keyExtractor={article => article.uri}
      hasPicture={article => !!article.imageUrl}
      renderItem={(article, slot) => (
        <LinkCard
          article={toLinkCardData(article)}
          size={slot.size}
          accent={slot.accent}
        />
      )}
    />
  )
}

/** Not in the archive, or not found: offer the address itself. */
export function ArticleNotFound({url}: {url: string}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const openLink = useOpenLink()
  return (
    <View
      testID="articleNotFound"
      style={[a.py_2xl, a.gap_md, a.align_start, {maxWidth: 560}]}>
      <Text style={[a.text_lg, a.font_bold, t.atoms.text]}>
        <Trans>We don’t have this article</Trans>
      </Text>
      <Text
        style={[a.text_md, a.leading_snug, t.atoms.text_contrast_medium]}
        numberOfLines={2}>
        {url}
      </Text>
      <Button
        label={l`Open the address in your browser`}
        color="secondary"
        size="small"
        onPress={() => openLink(url)}>
        <ButtonText>
          <Trans>Open the address</Trans>
        </ButtonText>
        <ButtonIcon icon={ExternalIcon} />
      </Button>
    </View>
  )
}
