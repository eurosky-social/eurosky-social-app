import {type UriString} from '@atproto/syntax'
import {type Facet, UnicodeString} from '@bsky/sdk/richtext'

import {type app} from '#/lexicons'
import {
  canEditPost,
  EDIT_WINDOW_MS,
  followEditorChange,
  followTextChange,
  getEditableText,
  getPostEditInfo,
  mergeKeptFacets,
  MIN_ACCOUNT_AGE_MS,
} from './edit-post'

const NOW = Date.parse('2026-06-01T00:00:00.000Z')
const OLD_ENOUGH_ACCOUNT = new Date(
  NOW - MIN_ACCOUNT_AGE_MS - 1000,
).toISOString()

function baseArgs(overrides: Partial<Parameters<typeof canEditPost>[0]> = {}) {
  return {
    isAuthor: true,
    createdAt: new Date(NOW - 1000).toISOString(),
    updatedAt: undefined,
    accountCreatedAt: OLD_ENOUGH_ACCOUNT,
    now: NOW,
    ...overrides,
  }
}

describe('canEditPost', () => {
  it('allows editing a fresh post by an eligible author', () => {
    expect(canEditPost(baseArgs())).toBe(true)
  })

  it('rejects non-authors', () => {
    expect(canEditPost(baseArgs({isAuthor: false}))).toBe(false)
  })

  it('rejects an already-edited post', () => {
    expect(
      canEditPost(baseArgs({updatedAt: new Date(NOW).toISOString()})),
    ).toBe(false)
  })

  it('fails closed when account age is unknown', () => {
    expect(canEditPost(baseArgs({accountCreatedAt: undefined}))).toBe(false)
    expect(canEditPost(baseArgs({accountCreatedAt: 'not-a-date'}))).toBe(false)
  })

  it('rejects accounts younger than the minimum age', () => {
    const tooNew = new Date(NOW - MIN_ACCOUNT_AGE_MS + 1000).toISOString()
    expect(canEditPost(baseArgs({accountCreatedAt: tooNew}))).toBe(false)
  })

  it('rejects edits after the window closes', () => {
    const stale = new Date(NOW - EDIT_WINDOW_MS - 1000).toISOString()
    expect(canEditPost(baseArgs({createdAt: stale}))).toBe(false)
  })

  it('allows editing exactly at the window boundary', () => {
    const atBoundary = new Date(NOW - EDIT_WINDOW_MS).toISOString()
    expect(canEditPost(baseArgs({createdAt: atBoundary}))).toBe(true)
  })

  it('fails closed for future-dated or unparseable createdAt', () => {
    expect(
      canEditPost(baseArgs({createdAt: new Date(NOW + 5000).toISOString()})),
    ).toBe(false)
    expect(canEditPost(baseArgs({createdAt: 'not-a-date'}))).toBe(false)
  })
})

describe('getPostEditInfo', () => {
  it('reports an unedited post', () => {
    const record = {
      $type: 'app.bsky.feed.post',
      text: 'hello',
      createdAt: new Date(NOW).toISOString(),
    } as app.bsky.feed.post.Main
    expect(getPostEditInfo(record)).toEqual({
      isEdited: false,
      updatedAt: undefined,
      originalText: undefined,
    })
  })

  it('reports an edited post with its original text', () => {
    const record = {
      $type: 'app.bsky.feed.post',
      text: 'new text',
      createdAt: new Date(NOW - 1000).toISOString(),
      updatedAt: new Date(NOW).toISOString(),
      originalText: 'old text',
    } as app.bsky.feed.post.Main
    expect(getPostEditInfo(record)).toEqual({
      isEdited: true,
      updatedAt: new Date(NOW).toISOString(),
      originalText: 'old text',
    })
  })
})

const FULL_URL = 'https://secrets.atmo.social/davidterterian.bsky.social'
const SHORT_URL = 'secrets.atmo.social/davidterteri...'
const TIME_URL = 'https://mu.social/profile/did:plc:bob/post/3lvideo?t=42'
const TIME_TEXT = '\u25B6\uFE0E 0:42'

/** A facet with one feature, on the first `label` in `text`. */
function facetOn(
  text: string,
  label: string,
  feature: Facet['features'][number],
): Facet {
  const index = text.indexOf(label)
  if (index === -1) throw new Error(`"${label}" is not in "${text}"`)
  const byteStart = new UnicodeString(text.slice(0, index)).length
  return {
    index: {byteStart, byteEnd: byteStart + new UnicodeString(label).length},
    features: [feature],
  }
}

function link(uri: string): Facet['features'][number] {
  return {$type: 'app.bsky.richtext.facet#link', uri: uri as UriString}
}

/** The text each facet covers. */
function labels(text: string, facets: Facet[]): string[] {
  const unicode = new UnicodeString(text)
  return facets.map(f => unicode.slice(f.index.byteStart, f.index.byteEnd))
}

describe('getEditableText', () => {
  it('writes shortened links out in full, leaving them to detection', () => {
    const text = `Hi 👋🏽 ${SHORT_URL} bye`
    expect(
      getEditableText({
        text,
        facets: [facetOn(text, SHORT_URL, link(FULL_URL))],
      }),
    ).toEqual({text: `Hi 👋🏽 ${FULL_URL} bye`, facets: []})
  })

  it('writes out links that only lost their protocol', () => {
    const text = 'see example.com/a'
    expect(
      getEditableText({
        text,
        facets: [facetOn(text, 'example.com/a', link('http://example.com/a'))],
      }),
    ).toEqual({text: 'see http://example.com/a', facets: []})
  })

  it('keeps links whose text is not their address', () => {
    const text = `Nice ${TIME_TEXT}`
    const time = facetOn(text, TIME_TEXT, link(TIME_URL))
    expect(getEditableText({text, facets: [time]})).toEqual({
      text,
      facets: [time],
    })
  })

  it('leaves links as shown when written out they detect differently', () => {
    const long = `https://example.com/${'a'.repeat(40)}`
    for (const [text, label, uri] of [
      // Detection drops the final ".".
      ['read example.com/foo.', 'example.com/foo.', 'https://example.com/foo.'],
      // Detection only takes a lowercase scheme.
      ['read example.com/foo', 'example.com/foo', 'HTTPS://example.com/foo'],
      // Detection needs a space or "(" before an address.
      ['"example.com/aaaaaaaaaaaa..."', 'example.com/aaaaaaaaaaaa...', long],
      ['「example.com/aaaaaaaaaaaa...」', 'example.com/aaaaaaaaaaaa...', long],
    ]) {
      const result = getEditableText({
        text,
        facets: [facetOn(text, label, link(uri))],
      })
      expect(result.text).toBe(text)
      expect(labels(result.text, result.facets)).toEqual([label])
    }
  })

  it('writes line breaks as the web editor reads them', () => {
    const text = `One\r\ntwo\rthree\r\n${SHORT_URL}\r\n${TIME_TEXT}`
    const result = getEditableText({
      text,
      facets: [
        facetOn(text, SHORT_URL, link(FULL_URL)),
        facetOn(text, TIME_TEXT, link(TIME_URL)),
      ],
    })
    expect(result.text).toBe(`One\ntwo\nthree\n${FULL_URL}\n${TIME_TEXT}`)
    expect(labels(result.text, result.facets)).toEqual([TIME_TEXT])
  })

  it('moves kept links past the links written out before them', () => {
    const text = `${SHORT_URL} 🎉 ${TIME_TEXT}`
    const result = getEditableText({
      text,
      facets: [
        facetOn(text, TIME_TEXT, link(TIME_URL)),
        facetOn(text, SHORT_URL, link(FULL_URL)),
      ],
    })
    expect(result.text).toBe(`${FULL_URL} 🎉 ${TIME_TEXT}`)
    expect(labels(result.text, result.facets)).toEqual([TIME_TEXT])
    expect(result.facets[0].features).toEqual([link(TIME_URL)])
  })

  it('ignores facets that are not links or have unusable ranges', () => {
    const text = '@alice.test 🎉 ok'
    const emojiStart = new UnicodeString('@alice.test ').length
    const at = (byteStart: number, byteEnd: number): Facet => ({
      index: {byteStart, byteEnd},
      features: [link('https://example.com/a-long-path-here')],
    })
    expect(
      getEditableText({
        text,
        facets: [
          facetOn(text, '@alice.test', {
            $type: 'app.bsky.richtext.facet#mention',
            did: 'did:plc:alice',
          }),
          at(emojiStart + 1, emojiStart + 4), // splits the emoji
          at(0, 999), // past the end
          at(3, 3), // empty
        ],
      }),
    ).toEqual({text, facets: []})
  })
})

describe('followTextChange', () => {
  const text = `Look ${TIME_TEXT} then`
  const facets = [facetOn(text, TIME_TEXT, link(TIME_URL))]

  it('moves facets by the bytes added before them', () => {
    const next = `Look 🎉🎉 ${TIME_TEXT} then`
    const result = followTextChange(facets, text, next)
    expect(labels(next, result)).toEqual([TIME_TEXT])
    expect(result[0].index.byteStart).toBe(facets[0].index.byteStart + 9)
  })

  it('moves facets by the bytes removed before them', () => {
    const next = `L ${TIME_TEXT} then`
    expect(labels(next, followTextChange(facets, text, next))).toEqual([
      TIME_TEXT,
    ])
  })

  it('leaves facets alone when text after them changes', () => {
    expect(
      followTextChange(facets, text, `Look ${TIME_TEXT} then more`),
    ).toEqual(facets)
  })

  it('keeps text typed right against a facet outside it', () => {
    for (const next of [`Look ${TIME_TEXT}! then`, `Look x${TIME_TEXT} then`]) {
      const result = followTextChange(facets, text, next)
      expect(labels(next, result)).toEqual([TIME_TEXT])
    }
  })

  it('drops facets the change touches', () => {
    expect(
      followTextChange(facets, text, `Look \u25B6\uFE0E 0:43 then`),
    ).toEqual([])
    expect(followTextChange(facets, text, 'Look then')).toEqual([])
    expect(followTextChange(facets, text, '')).toEqual([])
  })

  it('finds the change on whole characters', () => {
    // An em dash and the play symbol both start with the UTF-8 byte 0xE2.
    const typed = `Look —${TIME_TEXT} then`
    const moved = followTextChange(facets, text, typed)
    expect(labels(typed, moved)).toEqual([TIME_TEXT])
    expect(labels(text, followTextChange(moved, typed, text))).toEqual([
      TIME_TEXT,
    ])
    // Emoji share their first two bytes.
    const hot = '🔥 hot deal'
    const hotFacets = [facetOn(hot, hot, link('https://example.com'))]
    expect(
      labels(`🎉${hot}`, followTextChange(hotFacets, hot, `🎉${hot}`)),
    ).toEqual([hot])
  })

  it('puts text typed right before a facet outside it, however it starts', () => {
    const click = 'click here'
    const clickFacets = [facetOn(click, click, link('https://example.com'))]
    for (const next of ['cclick here', 'check click here']) {
      expect(labels(next, followTextChange(clickFacets, click, next))).toEqual([
        click,
      ])
    }
  })

  it('follows trimming the start or end of the text exactly', () => {
    const prev = ' \n hello '
    const hello = [facetOn(prev, ' hello', link('https://example.com'))]
    expect(labels(' hello ', followTextChange(hello, prev, ' hello '))).toEqual(
      [' hello'],
    )
    expect(
      labels(' \n hello', followTextChange(hello, prev, ' \n hello')),
    ).toEqual([' hello'])
  })

  it('keeps one facet when one of two identical ones is deleted', () => {
    const two = `${TIME_TEXT}${TIME_TEXT}`
    const both = [
      facetOn(two, TIME_TEXT, link(TIME_URL)),
      {
        index: {
          byteStart: new UnicodeString(TIME_TEXT).length,
          byteEnd: new UnicodeString(two).length,
        },
        features: [link(TIME_URL)],
      },
    ]
    expect(labels(TIME_TEXT, followTextChange(both, two, TIME_TEXT))).toEqual([
      TIME_TEXT,
    ])
  })

  it('keeps facets on both sides of a change between them', () => {
    const two = `${TIME_TEXT} and my site`
    const both = [
      facetOn(two, TIME_TEXT, link(TIME_URL)),
      facetOn(two, 'my site', link('https://example.com')),
    ]
    const next = `${TIME_TEXT} and also 👀 my site`
    expect(labels(next, followTextChange(both, two, next))).toEqual([
      TIME_TEXT,
      'my site',
    ])
  })
})

describe('followEditorChange', () => {
  const text = `Look ${TIME_TEXT}`
  const opened = {
    keptFacets: [facetOn(text, TIME_TEXT, link(TIME_URL))],
    keptHistory: [{text, facets: [facetOn(text, TIME_TEXT, link(TIME_URL))]}],
  }

  it('brings facets back when the text goes back to one seen before', () => {
    const broken = `Look ${TIME_TEXT.slice(0, -1)}`
    let state = followEditorChange(opened, text, broken)
    expect(state.keptFacets).toEqual([])
    state = followEditorChange(state, broken, text)
    expect(labels(text, state.keptFacets)).toEqual([TIME_TEXT])
  })

  it('remembers a bounded number of texts, always with the first', () => {
    let state = opened
    let prev = text
    for (let i = 0; i < 300; i++) {
      const next = `${i} ${text}`
      state = followEditorChange(state, prev, next)
      prev = next
    }
    expect(state.keptHistory).toHaveLength(100)
    expect(state.keptHistory[0].text).toBe(text)
    state = followEditorChange(state, prev, 'gone')
    state = followEditorChange(state, 'gone', text)
    expect(labels(text, state.keptFacets)).toEqual([TIME_TEXT])
  })
})

describe('mergeKeptFacets', () => {
  it('puts kept facets over the detected ones they overlap', () => {
    const text = 'a example.com/foo. b @bob.test'
    const kept = facetOn(
      text,
      'example.com/foo.',
      link('https://example.com/foo.'),
    )
    const detectedLink = facetOn(
      text,
      'example.com/foo',
      link('https://example.com/foo'),
    )
    const mention = facetOn(text, '@bob.test', {
      $type: 'app.bsky.richtext.facet#mention',
      did: 'did:plc:bob',
    })
    expect(mergeKeptFacets([kept], [mention, detectedLink])).toEqual([
      kept,
      mention,
    ])
    expect(mergeKeptFacets([kept], undefined)).toEqual([kept])
  })
})
