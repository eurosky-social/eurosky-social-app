import {View} from 'react-native'
import {RichText as RichTextAPI} from '@bsky/sdk/richtext'

import {type Shadow} from '#/state/cache/post-shadow'
import {atoms as a, useTheme, web} from '#/alf'
import {Embed} from '#/components/Post/Embed'
import {ImageEmbed} from '#/components/Post/Embed/ImageEmbed'
import {PostEmbedViewContext} from '#/components/Post/Embed/types'
import {VideoEmbed} from '#/components/Post/Embed/VideoEmbed'
import {TranslatedPost} from '#/components/Post/Translated'
import {RichText} from '#/components/RichText'
import {type PostArticle} from '#/features/articles/articles'
import {PublisherCard} from '#/features/publishers/PublisherCard'
import {type app} from '#/lexicons'
import {splitHeadline} from './headline'
import {OriginalPost} from './OriginalPost'
import {
  ArticleSource,
  StoryActions,
  storyHeadlineStyle,
  StoryMedia,
  useStoryHeadlineSize,
} from './parts'

/**
 * A publisher post led by the post itself, in the same order as an article
 * story: any images or GIF as the hero, the first line as the headline, the
 * rest of the text, actions and stats, then the byline. Quoted posts, untitled
 * links and rich link cards sit under the byline in their normal card design.
 *
 * In compact form (the post shown above a reply) only the media, headline and
 * byline remain, so the reply stays the focus.
 *
 * The caller owns the moderation boundary, deletion handling and the
 * interactive slots.
 */
export function PostStory({
  article,
  post,
  showFollow = true,
  actions,
  stats,
  gutter = 0,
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
  /** Horizontal padding around the story, which wide media bleeds into on phones. */
  gutter?: number
  /** The shortened form shown above a reply. */
  compact?: boolean
  /** Called when the reader opens the post's media or embed. */
  onOpen?: () => void
}) {
  const t = useTheme()
  const {record} = article.item
  const {headline, body} = splitHeadline(
    new RichTextAPI({text: record.text, facets: record.facets}),
  )
  const headlineText = headline.text.trim()
  const headlineSize = useStoryHeadlineSize(headlineText.length, compact)
  /*
   * With media as the hero, only a quoted post is left to show; otherwise the
   * whole embed (quote, untitled link or rich card) keeps its normal design.
   */
  const embed = article.media ? article.quote : post.embed

  const showTextCell =
    !!headlineText || compact || (!compact && (!!body || !!actions))
  const cell = [a.border_b, t.atoms.border_contrast_low]

  return (
    <View>
      <PostMedia
        article={article}
        post={post}
        gutter={gutter}
        compact={compact}
      />

      {showTextCell && (
        <View style={[a.p_lg, a.gap_md, cell]}>
          {!!headlineText && (
            <View testID="postStoryHeadline" accessibilityRole="header">
              <RichText
                enableTags
                selectable
                value={headline}
                authorHandle={post.author.handle}
                shouldProxyLinks
                style={[
                  a.w_full,
                  a.font_semi_bold,
                  t.atoms.text,
                  web({overflowWrap: 'anywhere'}),
                  storyHeadlineStyle(headlineSize),
                ]}
              />
            </View>
          )}

          {!compact && !!body && (
            <View testID="postStoryBody">
              <RichText
                enableTags
                enableCode
                selectable
                value={body}
                authorHandle={post.author.handle}
                shouldProxyLinks
                style={[a.text_lg, a.leading_relaxed]}
              />
            </View>
          )}

          {!compact && (
            <TranslatedPost post={post} postTextStyle={[a.text_md]} />
          )}

          {compact && <ArticleSource post={post} article={article} />}

          {!compact && !!actions && (
            <StoryActions testID="postStoryActions">{actions}</StoryActions>
          )}
          {!compact && stats}
        </View>
      )}

      {!compact && (
        <>
          <OriginalPost article={article} post={post} showText={false}>
            {!!embed && (
              <View testID="postStoryEmbed">
                <Embed
                  embed={embed}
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

/**
 * The post's own media. A single wide image gets the wide hero and a tall one
 * stays in the reading column; several images form a wide carousel. GIF-style
 * uploads loop in the reading column.
 */
function PostMedia({
  article,
  post,
  gutter,
  compact,
}: {
  article: PostArticle
  post: Shadow<app.bsky.feed.defs.PostView>
  gutter: number
  compact: boolean
}) {
  const media = article.media
  if (!media) return null

  if (media.type === 'video') {
    return (
      <StoryMedia width="column">
        <VideoEmbed embed={media.view} post={post} />
      </StoryMedia>
    )
  }

  const count =
    media.type === 'images' ? media.view.images.length : media.view.items.length
  const first = media.type === 'images' ? media.view.images[0] : undefined
  const tall =
    count === 1 &&
    !!first?.aspectRatio &&
    first.aspectRatio.height > first.aspectRatio.width
  const width = compact || tall ? 'column' : 'wide'

  return (
    <StoryMedia width={width} gutter={gutter}>
      <ImageEmbed
        embed={media}
        imageLayout={count > 1 ? 'carousel' : undefined}
        post={post}
        viewContext={PostEmbedViewContext.ThreadHighlighted}
        style={[a.mt_0]}
      />
    </StoryMedia>
  )
}
