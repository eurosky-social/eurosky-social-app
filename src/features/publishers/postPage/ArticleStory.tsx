import {useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {useLingui} from '@lingui/react/macro'

import {parseAltFromGIFDescription} from '#/lib/gif-alt-text'
import {type Shadow} from '#/state/cache/post-shadow'
import {useExternalEmbedsPrefs} from '#/state/preferences'
import {atoms as a, useTheme, web} from '#/alf'
import {Link} from '#/components/Link'
import {Embed} from '#/components/Post/Embed'
import {ExternalGif} from '#/components/Post/Embed/ExternalEmbed/ExternalGif'
import {ExternalPlayer} from '#/components/Post/Embed/ExternalEmbed/ExternalPlayer'
import {GifEmbed} from '#/components/Post/Embed/ExternalEmbed/Gif'
import {PostEmbedViewContext} from '#/components/Post/Embed/types'
import {Text} from '#/components/Typography'
import {type PostArticle} from '#/features/articles/articles'
import {PublisherCard} from '#/features/publishers/PublisherCard'
import {type app} from '#/lexicons'
import {type StoryLinkMedia, storyLinkMedia} from './linkMedia'
import {OriginalPost} from './OriginalPost'
import {
  ArticleSource,
  ReadArticleButton,
  StoryActions,
  storyHeadlineStyle,
  StoryMedia,
  useCardHeadlineSize,
} from './parts'
import {articleSourceDomain} from './sourceDomain'

/** Open Graph images are usually 1.91:1; used until the real size is known. */
const DEFAULT_HERO_ASPECT_RATIO = 1.91
/** Keeps a compact story's image short, so the reply below stays in view. */
const COMPACT_HERO_MAX_HEIGHT = 240
/** Keeps the card's image from pushing the headline below the fold. */
const CARD_HERO_MAX_HEIGHT = 420
/** Same hover and press feedback as news cards. */
const HOVER_DIM = 'rgba(0,0,0,0.08)'
const PRESSED_OPACITY = 0.85
/**
 * The narrowest the action bar can be beside Read article; on narrower cards
 * it wraps onto its own line.
 */
const ACTIONS_MIN_WIDTH = 280
/** Read article sits as far from the actions as they sit from each other. */
const CONTROLS_GAP = 18

/**
 * A publisher's linked article on its post page, as flush cells divided by
 * hairlines: the article (image, source, headline, summary, then Read article
 * beside its actions), then the publisher's original post and the publisher.
 * Like news cards, the whole article card opens the article.
 *
 * The hero is the link's player, GIF or preview image, following the reader's
 * External media setting. In compact form (the post shown above a reply) only
 * the hero, headline, Read article and byline remain, so the reply stays the
 * focus.
 *
 * The caller owns the moderation boundary, deletion handling and the
 * interactive slots, so this stays a layout of the article itself.
 */
export function ArticleStory({
  article,
  post,
  showFollow = true,
  actions,
  stats,
  compact = false,
  onOpen,
}: {
  article: PostArticle
  post: Shadow<app.bsky.feed.defs.PostView>
  /** Whether the publisher card offers Follow (not on your own account). */
  showFollow?: boolean
  /** The post's action bar, directly under the byline. */
  actions?: React.ReactNode
  /** Engagement counts and known likers, under the action bar. */
  stats?: React.ReactNode
  /** The shortened form shown above a reply. */
  compact?: boolean
  /** Called when the reader opens the article or its media. */
  onOpen?: () => void
}) {
  const t = useTheme()
  const [hovered, setHovered] = useState(false)
  const [pressed, setPressed] = useState(false)
  const externalEmbedsPrefs = useExternalEmbedsPrefs()
  const url = article.url ?? ''
  const domain = articleSourceDomain(url)
  const headlineSize = useCardHeadlineSize(article.title.length, compact)
  const media: StoryLinkMedia = article.external
    ? storyLinkMedia(article.external, externalEmbedsPrefs)
    : {type: 'none'}

  return (
    <View>
      <View
        testID="articleStoryCard"
        style={[
          a.relative,
          a.w_full,
          a.border_b,
          t.atoms.border_contrast_low,
          pressed && {opacity: PRESSED_OPACITY},
        ]}>
        {/*
         * Like news cards, the whole card opens the article. The link lies
         * under the content, which lets clicks through except on its own
         * controls (the publisher, media players, Read article and the
         * actions). Read article opens the same article for keyboards and
         * screen readers, so this link stays out of their way.
         */}
        {!!url && (
          <Link
            testID="articleStoryCardLink"
            to={url}
            label={article.title}
            onPress={onOpen}
            tabIndex={-1}
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onHoverIn={() => setHovered(true)}
            onHoverOut={() => setHovered(false)}
            onPressIn={() => setPressed(true)}
            onPressOut={() => setPressed(false)}
            style={[a.absolute, a.inset_0, web({outlineStyle: 'none'})]}>
            <View />
          </Link>
        )}
        <ArticleHero
          media={media}
          article={article}
          post={post}
          compact={compact}
          dimmed={hovered}
        />
        <View pointerEvents="box-none" style={[a.p_lg, a.gap_md]}>
          <ArticleSource post={post} article={article} domain={domain} />
          <View pointerEvents="none">
            <Text
              emoji
              testID="articleStoryHeadline"
              accessibilityRole="header"
              style={[
                a.w_full,
                a.font_semi_bold,
                t.atoms.text,
                web({overflowWrap: 'anywhere'}),
                storyHeadlineStyle(headlineSize),
                hovered && {textDecorationLine: 'underline'},
              ]}>
              {article.title}
            </Text>
          </View>
          {!compact && !!article.description && (
            <View pointerEvents="none">
              <Text
                emoji
                testID="articleStorySummary"
                style={[
                  a.text_md,
                  a.leading_relaxed,
                  t.atoms.text_contrast_high,
                ]}>
                {article.description}
              </Text>
            </View>
          )}
          <View
            testID="articleStoryCta"
            pointerEvents="box-none"
            style={[
              a.flex_row,
              a.flex_wrap,
              a.align_center,
              a.gap_md,
              {columnGap: CONTROLS_GAP},
            ]}>
            {!!url && (
              <ReadArticleButton url={url} domain={domain} onOpen={onOpen} />
            )}
            {!compact && !!actions && (
              <View style={[a.flex_1, {minWidth: ACTIONS_MIN_WIDTH}]}>
                <StoryActions testID="articleStoryActions">
                  {actions}
                </StoryActions>
              </View>
            )}
          </View>
          {!compact && stats}
        </View>
      </View>

      {!compact && (
        <>
          <OriginalPost article={article} post={post}>
            {!!article.quote && (
              <View testID="articleStoryQuote">
                <Embed
                  embed={article.quote}
                  post={post}
                  moderation={article.item.moderation}
                  viewContext={PostEmbedViewContext.ThreadHighlighted}
                  onOpen={onOpen}
                />
              </View>
            )}
          </OriginalPost>
          <PublisherCard
            did={post.author.did}
            framed
            hideFollow={!showFollow}
          />
        </>
      )}
    </View>
  )
}

/** The link's player, GIF or preview image, flush to the top of the card. */
function ArticleHero({
  media,
  article,
  post,
  compact,
  dimmed,
}: {
  media: StoryLinkMedia
  article: PostArticle
  post: Shadow<app.bsky.feed.defs.PostView>
  compact: boolean
  /** While the card is hovered, like news cards. */
  dimmed: boolean
}) {
  const external = article.external
  if (!external) return null
  switch (media.type) {
    case 'player':
      return (
        <StoryMedia width={compact ? 'column' : media.width}>
          <ExternalPlayer link={external} params={media.params} post={post} />
        </StoryMedia>
      )
    case 'gif': {
      if (media.provider === 'external') {
        return (
          <StoryMedia width="column">
            <ExternalGif link={external} params={media.params} />
          </StoryMedia>
        )
      }
      const alt = parseAltFromGIFDescription(external.description)
      return (
        <StoryMedia width="column">
          <GifEmbed
            params={media.params}
            thumb={external.thumb}
            altText={alt.alt}
            isPreferredAltText={alt.isPreferred}
          />
        </StoryMedia>
      )
    }
    case 'image':
      return <StoryHero article={article} compact={compact} dimmed={dimmed} />
    case 'none':
      return null
  }
}

/** The article's preview image across the top of the card. */
function StoryHero({
  article,
  compact,
  dimmed,
}: {
  article: PostArticle
  compact: boolean
  dimmed: boolean
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const [aspectRatio, setAspectRatio] = useState(DEFAULT_HERO_ASPECT_RATIO)

  /*
   * Part of the card's link, so clicks pass through to it. Like the link, it
   * stays out of screen reader order: Read article opens the same article.
   */
  return (
    <View
      testID="articleStoryHero"
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[a.w_full]}>
      <Image
        source={{uri: article.image}}
        accessibilityLabel={article.imageAlt}
        accessibilityHint={l`Opens the article`}
        accessibilityIgnoresInvertColors
        contentFit="cover"
        transition={150}
        onLoad={event => {
          const {width, height} = event.source
          if (width > 0 && height > 0) setAspectRatio(width / height)
        }}
        style={[
          a.w_full,
          t.atoms.bg_contrast_25,
          {
            aspectRatio,
            maxHeight: compact ? COMPACT_HERO_MAX_HEIGHT : CARD_HERO_MAX_HEIGHT,
          },
        ]}
      />
      {dimmed && (
        <View
          testID="articleStoryHeroDim"
          style={[a.absolute, a.inset_0, {backgroundColor: HOVER_DIM}]}
        />
      )}
    </View>
  )
}
