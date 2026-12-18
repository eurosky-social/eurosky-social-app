import {getChatInviteCodeFromUrl} from '#/lib/strings/url-helpers'
import {getAtCardProvider} from '#/components/Post/Embed/AtCard/providers'
import {isStandardSiteEmbed} from '#/components/Post/Embed/StandardSiteEmbed/utils'
import {type PostArticle} from '#/features/articles/articles'
import {matchCustomEmbed} from '#/features/customEmbeds/registry'

/**
 * How a publisher post reads on its post page.
 *
 * - `article`: led by a linked story with a real title (its hero may be the
 *   preview image, a player or a GIF).
 * - `post`: led by the post itself - its first line becomes the headline over
 *   any images or GIF. Covers text, quotes, untitled links and rich link cards,
 *   which keep their own card design.
 * - `undefined`: video, which keeps its existing layout until it hands off to
 *   Shorts.
 */
export type PublisherStoryKind = 'article' | 'post'

export function publisherStoryKind(
  article: PostArticle,
): PublisherStoryKind | undefined {
  const media = article.media
  if (media?.type === 'video' && media.view.presentation !== 'gif') {
    return undefined
  }
  const external = article.external
  if (
    external?.title.trim() &&
    !media &&
    !matchCustomEmbed(external) &&
    !getAtCardProvider(external.uri) &&
    !isStandardSiteEmbed(external) &&
    !getChatInviteCodeFromUrl(external.uri)
  ) {
    return 'article'
  }
  return 'post'
}
