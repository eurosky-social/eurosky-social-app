import {describe, expect, it} from '@jest/globals'

import {
  cleanTopic,
  encodeTopicTag,
  graphemeLength,
  parseTopicTag,
  TAG_MAX_BYTES,
  TOPIC_TAG_PREFIX,
  topicKey,
  topicOfTags,
  topicTagFor,
  topicTagOf,
  utf8Length,
} from '../tag'

/*
 * The topics service's examples (github.com/eurosky-social/topics, test/topic.test.ts): the app
 * and the service have to agree on every one of them, or a topic chosen here
 * lands on another topic there.
 */

// 40 graphemes of "x" stacked with 12 combining marks each (25 bytes per
// grapheme; "x" has no precomposed forms, so NFKC leaves them): more bytes
// than a tag holds.
const HEAVY = `x${'̀́̂̃̄̅̆̇̈̉̊̋'}`.repeat(40)

describe('the topic tag', () => {
  it('leaves 43 graphemes of a 64-grapheme tag, more than the 40 writers use', () => {
    expect(TOPIC_TAG_PREFIX).toBe('social.eurosky.topic:')
    expect(TOPIC_TAG_PREFIX.length).toBe(21)
  })

  it('cleans a topic: one space between words, no leading #, no invisible characters', () => {
    expect(cleanTopic('  Photo   of\tthe\nDay  ')).toBe('Photo of the Day')
    expect(cleanTopic('##Photo')).toBe('Photo')
    expect(cleanTopic('# Photo')).toBe('Photo')
    expect(cleanTopic('Photo​graphy')).toBe('Photography')
    expect(cleanTopic('evil‮txt')).toBe('eviltxt')
    // NFKC: full-width letters become ordinary ones.
    expect(cleanTopic('ＡＢＣ')).toBe('ABC')
    // The zero-width joiner of an emoji sequence stays.
    expect(cleanTopic('👩‍💻 Coding')).toBe('👩‍💻 Coding')
  })

  it.each([
    ['Photo of the Day', 'photooftheday'],
    ['photo of the day', 'photooftheday'],
    ['#PhotoOfTheDay', 'photooftheday'],
    ['photo_of_the_day', 'photooftheday'],
    ["Women's Health", 'womenshealth'],
    ['Industry 4.0', 'industry40'],
    ['Café Culture', 'caféculture'],
    ['Формула 1', 'формула1'],
    ['İstanbul', 'i\u0307stanbul'],
    ['🍕', '🍕'],
  ])('groups %s under the key %s', (written, key) => {
    expect(topicKey(written)).toBe(key)
  })

  it('matches a hashtag to the topic people would call the same', () => {
    expect(topicKey('#PhotoOfTheDay')).toBe(topicKey('Photo of the Day'))
    expect(topicKey("Women's Health")).toBe(topicKey('#WomensHealth'))
    expect(topicKey('Industry 4.0')).toBe(topicKey('#Industry40'))
    expect(topicKey('!!!')).toBe('')
  })

  it('reads a tag: the prefix, then the topic as spelled', () => {
    expect(parseTopicTag('social.eurosky.topic:Photo of the Day')).toEqual({
      display: 'Photo of the Day',
      key: 'photooftheday',
    })
    expect(parseTopicTag('social.eurosky.topic:  Ratio: 16:9 ')).toEqual({
      display: 'Ratio: 16:9',
      key: 'ratio169',
    })
    expect(parseTopicTag('Photo of the Day')).toBeNull()
    expect(parseTopicTag('social.eurosky.topic')).toBeNull()
    expect(parseTopicTag('social.eurosky.topic:')).toBeNull()
    expect(parseTopicTag('social.eurosky.topic:  ?! ')).toBeNull()
    expect(parseTopicTag('social.eurosky.topics:Photo')).toBeNull()
    expect(parseTopicTag(42)).toBeNull()
    // Longer than a tag may be: not a valid record, ignored.
    expect(parseTopicTag(`social.eurosky.topic:${'x'.repeat(44)}`)).toBeNull()
    // Up to what fits is read, even past the 40 writers keep to.
    expect(
      parseTopicTag(`social.eurosky.topic:${'x'.repeat(43)}`)?.display,
    ).toHaveLength(43)
  })

  it("takes a post's topic from the first usable topic tag among its tags", () => {
    expect(
      topicOfTags([
        'flashes-app-ln3348nvl89',
        'social.eurosky.topic:',
        'social.eurosky.topic:Formula 1',
        'social.eurosky.topic:Other',
      ]),
    ).toEqual({display: 'Formula 1', key: 'formula1'})
    expect(topicOfTags(['meta:v=1'])).toBeNull()
    expect(topicOfTags(undefined)).toBeNull()
  })

  it('writes a tag cleaned, with at most 40 graphemes', () => {
    expect(encodeTopicTag('  #Photo of the  Day ')).toBe(
      'social.eurosky.topic:Photo of the Day',
    )
    expect(encodeTopicTag('👩‍💻'.repeat(40)).length).toBeGreaterThan(0)
    expect(() => encodeTopicTag('x'.repeat(41))).toThrow(
      expect.objectContaining({code: 'TopicTooLong'}),
    )
    expect(() => encodeTopicTag(' # ')).toThrow(
      expect.objectContaining({code: 'EmptyTopic'}),
    )
    expect(() => encodeTopicTag('...')).toThrow(
      expect.objectContaining({code: 'EmptyTopic'}),
    )
    // 40 graphemes, but more bytes than a tag holds.
    expect(() => encodeTopicTag(HEAVY)).toThrow(
      expect.objectContaining({code: 'TopicTooLong'}),
    )
  })

  it('shortens a known spelling to what a tag holds', () => {
    expect(topicTagFor('Photo of the Day')).toBe(
      'social.eurosky.topic:Photo of the Day',
    )
    expect(topicTagFor('x'.repeat(64))).toBe(
      `social.eurosky.topic:${'x'.repeat(40)}`,
    )
    const heavy = topicTagFor(HEAVY)
    expect(utf8Length(heavy)).toBeLessThanOrEqual(TAG_MAX_BYTES)
    expect(parseTopicTag(heavy)).not.toBeNull()
  })

  it("gives a post the tag for the composer's topic, or none", () => {
    expect(topicTagOf('  #Photo of the  Day ')).toBe(
      'social.eurosky.topic:Photo of the Day',
    )
    // A long hashtag still fits.
    expect(topicTagOf(`#${'x'.repeat(60)}`)).toBe(
      `social.eurosky.topic:${'x'.repeat(40)}`,
    )
    expect(topicTagOf('')).toBeUndefined()
    expect(topicTagOf('  ')).toBeUndefined()
    expect(topicTagOf('?!')).toBeUndefined()
  })

  it('counts graphemes as people see them', () => {
    expect(graphemeLength('👩‍💻')).toBe(1)
    expect(graphemeLength('Café')).toBe(4)
  })
})
