import {
  type EmbedPlayerParams,
  exemptExternalEmbedSources,
  getEmbedPlayerMediaType,
  parseEmbedPlayerFromUrl,
} from '#/lib/strings/embed-player'
import {type useExternalEmbedsPrefs} from '#/state/preferences'
import {type app} from '#/lexicons'

export type StoryLinkMedia =
  | {type: 'player'; params: EmbedPlayerParams; width: 'wide' | 'column'}
  | {type: 'gif'; params: EmbedPlayerParams; provider: 'embedded' | 'external'}
  | {type: 'image'}
  | {type: 'none'}

/**
 * The hero for a linked story. Players and GIFs follow the reader's External
 * media setting exactly as normal posts do: a hidden source falls back to the
 * preview image, and Tenor/Klipy GIFs are exempt. Video players get the wide
 * hero; audio and other players stay in the reading column.
 */
export function storyLinkMedia(
  link: app.bsky.embed.external.ViewExternal,
  prefs: ReturnType<typeof useExternalEmbedsPrefs>,
): StoryLinkMedia {
  const params = parseEmbedPlayerFromUrl(link.uri)
  const allowed =
    params &&
    (prefs?.[params.source] !== 'hide' ||
      exemptExternalEmbedSources.has(params.source))
  if (params && allowed) {
    if (params.source === 'tenor' || params.source === 'klipy') {
      return {type: 'gif', params, provider: 'embedded'}
    }
    if (params.isGif) {
      return {type: 'gif', params, provider: 'external'}
    }
    return {
      type: 'player',
      params,
      width:
        getEmbedPlayerMediaType(params.type) === 'video' ? 'wide' : 'column',
    }
  }
  return link.thumb ? {type: 'image'} : {type: 'none'}
}
