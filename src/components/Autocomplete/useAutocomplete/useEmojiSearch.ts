import {useCallback} from 'react'
import {type Emoji, type EmojiMartData} from '@emoji-mart/data'
import Fuse from 'fuse.js'

import {useGetEmojis} from '#/lib/useGetEmojis'
import {type AutocompleteEmoji} from '#/components/Autocomplete/types'

type EmojiIndex = {
  /** Every emoji in picker order, so the common faces come first. */
  emojis: Emoji[]
  fuse: Fuse<Emoji>
}

/*
 * Lazily built search index. Built once on first search, then reused for all
 * subsequent searches.
 */
let emojiIndex: EmojiIndex | null = null

export type EmojiSearch = (
  query: string,
  limit?: number,
  exactOnly?: boolean,
) => Promise<AutocompleteEmoji[]>

/** Resolves a canonical emoji ID or alias without fuzzy matching. */
export function findExactEmoji(
  data: Pick<EmojiMartData, 'emojis' | 'aliases'>,
  query: string,
): Emoji | undefined {
  const normalizedQuery = query.toLowerCase()
  const directEmoji = data.emojis[normalizedQuery]
  if (directEmoji?.id === normalizedQuery) return directEmoji

  const aliasId = data.aliases[normalizedQuery]
  return typeof aliasId === 'string' ? data.emojis[aliasId] : undefined
}

export function createEmojiIndex(
  data: Pick<EmojiMartData, 'emojis' | 'categories'>,
): EmojiIndex {
  const emojis = data.categories.flatMap(category =>
    category.emojis.map(id => data.emojis[id]),
  )
  return {
    emojis,
    fuse: new Fuse(emojis, {
      keys: ['id', 'name', 'keywords'],
      threshold: 0.3,
    }),
  }
}

/**
 * Whether a keyword is the two-letter country code of a flag. Those match
 * the start of a lot of short queries ("sm", "la") without being what the
 * person is after.
 */
function isFlagCountryCode(emoji: Emoji, keyword: string) {
  return emoji.id.startsWith('flag-') && keyword.length === 2
}

/**
 * Ranks emojis for a shortcode query. The first result is what Enter
 * inserts, so predictable matches go first: the exact shortcode or alias,
 * then shortcodes starting with the query, then shortcodes or keywords with
 * a word starting with the query, and only then fuzzy matches.
 */
export function searchEmojis(
  data: Pick<EmojiMartData, 'emojis' | 'aliases'>,
  index: EmojiIndex,
  query: string,
  limit: number,
): Emoji[] {
  const normalizedQuery = query.toLowerCase()
  if (!normalizedQuery) return []

  const shortcodePrefix: Emoji[] = []
  const wordPrefix: Emoji[] = []

  for (const emoji of index.emojis) {
    if (emoji.id.startsWith(normalizedQuery)) {
      shortcodePrefix.push(emoji)
    } else if (
      emoji.id.split(/[_-]/).some(word => word.startsWith(normalizedQuery)) ||
      emoji.keywords.some(
        keyword =>
          !isFlagCountryCode(emoji, keyword) &&
          keyword.startsWith(normalizedQuery),
      )
    ) {
      wordPrefix.push(emoji)
    }
  }

  const results: Emoji[] = []
  const seen = new Set<string>()
  const add = (emoji: Emoji | undefined) => {
    if (!emoji || seen.has(emoji.id) || results.length >= limit) return
    seen.add(emoji.id)
    results.push(emoji)
  }

  add(findExactEmoji(data, normalizedQuery))
  shortcodePrefix.forEach(add)
  wordPrefix.forEach(add)

  if (results.length < limit) {
    index.fuse
      .search(normalizedQuery, {limit: limit + results.length})
      .forEach(result => add(result.item))
  }

  return results
}

function toAutocompleteEmoji(emoji: Emoji): AutocompleteEmoji {
  return {
    key: emoji.id,
    type: 'emoji',
    value: emoji.skins[0].native,
    emoji,
  }
}

export function useEmojiSearch(): EmojiSearch {
  const getEmojis = useGetEmojis()

  return useCallback(
    async (query: string, limit: number = 8, exactOnly: boolean = false) => {
      const data = await getEmojis()

      if (exactOnly) {
        const exactEmoji = findExactEmoji(data, query)
        return exactEmoji ? [toAutocompleteEmoji(exactEmoji)] : []
      }

      emojiIndex ??= createEmojiIndex(data)

      return searchEmojis(data, emojiIndex, query, limit).map(
        toAutocompleteEmoji,
      )
    },
    [getEmojis],
  )
}
