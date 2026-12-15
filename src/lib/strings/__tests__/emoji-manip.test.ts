import {describe, expect, it} from '@jest/globals'

import {
  getClosedEmojiShortcode,
  getEmojiAt,
  insertEmojiAt,
  isEmojiShortcodeQuery,
} from '../emoji-manip'

describe('getEmojiAt', () => {
  it('finds a shortcode query at the beginning of the text', () => {
    expect(getEmojiAt(':wav', 4)).toEqual({value: 'wav', index: 0})
  })

  it('finds a shortcode query after whitespace', () => {
    expect(getEmojiAt('hello :waving_hand', 18)).toEqual({
      value: 'waving_hand',
      index: 6,
    })
  })

  it('finds a query when the cursor is within it', () => {
    expect(getEmojiAt(':wave later', 3)).toEqual({value: 'wave', index: 0})
  })

  it('does not treat colons inside words or URLs as triggers', () => {
    expect(getEmojiAt('time:wave', 9)).toBeUndefined()
    expect(getEmojiAt('https://example.com:8080', 24)).toBeUndefined()
  })

  it.each(['hi :D', 'hi :P', ':3', 'at :30', 'hi :-', 'hi :s', 'Bonjour :'])(
    'does not treat "%s" as a shortcode query',
    text => {
      expect(getEmojiAt(text, text.length)).toBeUndefined()
    },
  )

  it.each(['hi :)', 'hi :-)', '::', 'a ::', 'std ::vector', '(:smile'])(
    'does not treat "%s" as a shortcode query',
    text => {
      expect(getEmojiAt(text, text.length)).toBeUndefined()
    },
  )

  it('counts positions in UTF-16 units when emoji come before the query', () => {
    const text = '👋🏽 👨‍👩‍👧 é :fir'

    expect(getEmojiAt(text, text.length)).toEqual({
      value: 'fir',
      index: text.length - 4,
    })
  })

  it('finds a query at the start of a later line', () => {
    expect(getEmojiAt('first\n:tad', 10)).toEqual({value: 'tad', index: 6})
  })

  it('finds the query at the cursor when there are several', () => {
    expect(getEmojiAt('a :fire b :wave', 7)).toEqual({value: 'fire', index: 2})
    expect(getEmojiAt('a :fire b :wave', 15)).toEqual({
      value: 'wave',
      index: 10,
    })
  })

  it('skips a completed shortcode before the query', () => {
    expect(getEmojiAt(':wave: :smi', 11)).toEqual({value: 'smi', index: 7})
  })

  it('finds nothing when the cursor is outside the query', () => {
    expect(getEmojiAt(':wave later', 8)).toBeUndefined()
  })

  it('finds the thumbs shortcodes', () => {
    expect(getEmojiAt('ok :+1', 6)).toEqual({value: '+1', index: 3})
    expect(getEmojiAt(':-1', 3)).toEqual({value: '-1', index: 0})
  })

  it('does not include a completed shortcode at either cursor position', () => {
    expect(getEmojiAt(':wave:', 5)).toBeUndefined()
    expect(getEmojiAt(':wave:', 6)).toBeUndefined()
  })
})

describe('insertEmojiAt', () => {
  it('replaces the active shortcode and adds a trailing space', () => {
    expect(insertEmojiAt('hello :wav', 10, '👋')).toBe('hello 👋 ')
  })

  it('does not duplicate existing whitespace', () => {
    expect(insertEmojiAt('hello :wav world', 10, '👋')).toBe('hello 👋 world')
  })

  it('replaces a query that follows other emoji', () => {
    const text = '👋🏽 👨‍👩‍👧 :fir'

    expect(insertEmojiAt(text, text.length, '🔥')).toBe('👋🏽 👨‍👩‍👧 🔥 ')
  })

  it('replaces a query before a line break without adding a space', () => {
    expect(insertEmojiAt('a :tad\nnext', 6, '🎉')).toBe('a 🎉\nnext')
  })

  it('adds a space when text follows the query directly', () => {
    expect(insertEmojiAt('a :fire) b', 7, '🔥')).toBe('a 🔥 ) b')
  })

  it('inserts a multi-codepoint emoji whole', () => {
    expect(insertEmojiAt(':fam', 4, '👨‍👩‍👧')).toBe('👨‍👩‍👧 ')
  })

  it('leaves an emoticon alone', () => {
    expect(insertEmojiAt('hi :D', 5, '👋')).toBe('hi :D')
  })

  it('preserves text when there is no shortcode at the cursor', () => {
    expect(insertEmojiAt('hello world', 5, '👋')).toBe('hello world')
  })

  it('does not replace a completed shortcode using a stale cursor', () => {
    expect(insertEmojiAt(':wave:', 5, '👋')).toBe(':wave:')
  })
})

describe('isEmojiShortcodeQuery', () => {
  it.each(['sm', 'smile', 'Smile', 't-rex', 'flag-de', '8ball', '+1', '-1'])(
    'accepts "%s"',
    query => {
      expect(isEmojiShortcodeQuery(query)).toBe(true)
    },
  )

  it.each([
    '',
    's',
    'D',
    'P',
    '3',
    '30',
    '100',
    ')',
    '-)',
    '/',
    ':',
    '-',
    '+',
    ':vector',
    'smile)',
    "'(",
  ])('rejects "%s"', query => {
    expect(isEmojiShortcodeQuery(query)).toBe(false)
  })
})

describe('getClosedEmojiShortcode', () => {
  it('finds a shortcode closed at the end of the text', () => {
    expect(getClosedEmojiShortcode('hi :smile', 'hi :smile:')).toEqual({
      value: 'smile',
      index: 3,
      end: 10,
    })
  })

  it('finds a shortcode closed in the middle of the text', () => {
    expect(getClosedEmojiShortcode('a :fire b', 'a :fire: b')).toEqual({
      value: 'fire',
      index: 2,
      end: 8,
    })
  })

  it('finds a shortcode after emoji and a newline', () => {
    const prev = '👋🏽 x\n:+1'

    expect(getClosedEmojiShortcode(prev, `${prev}:`)).toEqual({
      value: '+1',
      index: prev.length - 3,
      end: prev.length + 1,
    })
  })

  it('ignores a completed shortcode that was already there', () => {
    expect(getClosedEmojiShortcode(':smile:', ':smile: ')).toBeUndefined()
    expect(getClosedEmojiShortcode(':smile:', ':smile:')).toBeUndefined()
    expect(getClosedEmojiShortcode(':smile: a', ':smile: ab')).toBeUndefined()
  })

  it('ignores a shortcode that arrives whole', () => {
    expect(getClosedEmojiShortcode('', ':smile:')).toBeUndefined()
    expect(getClosedEmojiShortcode('hi ', 'hi :smile:')).toBeUndefined()
  })

  it('ignores deletions', () => {
    expect(getClosedEmojiShortcode(':smile:x', ':smile:')).toBeUndefined()
  })

  it.each([
    ['at 10', 'at 10:'],
    ['hi :D', 'hi :D:'],
    ['note', 'note:'],
    ['https://example.com', 'https://example.com:'],
    ['a :', 'a ::'],
    [':smile:', '::smile:'],
    ['hi :smile', 'hi ::smile'],
  ])('ignores a colon that closes nothing: "%s" to "%s"', (prev, text) => {
    expect(getClosedEmojiShortcode(prev, text)).toBeUndefined()
  })
})
