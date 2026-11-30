import Emojis, {type EmojiMartData} from '@emoji-mart/data'
import {describe, expect, it} from '@jest/globals'

import {createEmojiIndex, findExactEmoji, searchEmojis} from './useEmojiSearch'

const data = Emojis as EmojiMartData

describe('findExactEmoji', () => {
  it('resolves an exact canonical shortcode', () => {
    expect(findExactEmoji(data, 'kiss')?.id).toBe('kiss')
  })

  it('resolves an exact alias', () => {
    expect(findExactEmoji(data, 'thumbsup')?.id).toBe('+1')
  })

  it('is case insensitive', () => {
    expect(findExactEmoji(data, 'KISS')?.id).toBe('kiss')
  })

  it('does not resolve a fuzzy match', () => {
    expect(findExactEmoji(data, 'kis')).toBeUndefined()
  })
})

describe('searchEmojis', () => {
  const index = createEmojiIndex(data)
  const search = (query: string, limit: number = 8) =>
    searchEmojis(data, index, query, limit).map(emoji => emoji.id)

  it('puts the exact shortcode first', () => {
    expect(search('smile')[0]).toBe('smile')
    expect(search('heart')[0]).toBe('heart')
    expect(search('fire')[0]).toBe('fire')
    expect(search('+1')).toEqual(['+1'])
  })

  it('puts an exact alias first', () => {
    expect(search('thumbsup')[0]).toBe('+1')
  })

  it('ranks shortcodes starting with the query before other matches', () => {
    const results = search('smi')

    expect(results[0]).toBe('smiley')
    expect(results.every(id => id.startsWith('smi'))).toBe(true)
  })

  it('does not let two-letter flag codes win short queries', () => {
    expect(search('sm')[0]).toBe('smiley')
    expect(search('sm')).not.toContain('flag-sm')
    expect(search('la')[0]).toBe('laughing')
    expect(search('la')).not.toContain('flag-la')
  })

  it('still finds flags by their shortcode', () => {
    expect(search('flag-sm')[0]).toBe('flag-sm')
    expect(search('de')[0]).toBe('de')
  })

  it('ranks a word inside a shortcode before fuzzy matches', () => {
    expect(search('party')[0]).toBe('partying_face')
    expect(search('check').slice(0, 3)).toContain('white_check_mark')
  })

  it('finds emojis by keyword', () => {
    expect(search('lol')).toContain('laughing')
    expect(search('germany')).toContain('de')
    expect(search('birthday')).toContain('tada')
  })

  it('falls back to fuzzy matches for a typo', () => {
    expect(search('hapy')).toContain('smile')
  })

  it('respects the limit and has no duplicates', () => {
    const results = search('heart', 5)

    expect(results).toHaveLength(5)
    expect(new Set(results).size).toBe(5)
  })

  it('returns nothing for an empty or unknown query', () => {
    expect(search('')).toEqual([])
    expect(search('zzqqzz')).toEqual([])
  })
})
