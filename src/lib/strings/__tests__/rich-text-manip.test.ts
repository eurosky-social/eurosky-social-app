import {type UriString} from '@atproto/syntax'
import {type Facet, RichText, UnicodeString} from '@bsky/sdk/richtext'

import {shortenLinks} from '#/lib/strings/rich-text-manip'

const LONG_URL = 'https://example.com/a/really/long/path'
const TIME_TEXT = '▶︎ 0:42'

function linkOn(text: string, label: string, uri: string): Facet {
  const byteStart = new UnicodeString(text.slice(0, text.indexOf(label))).length
  return {
    index: {byteStart, byteEnd: byteStart + new UnicodeString(label).length},
    features: [{$type: 'app.bsky.richtext.facet#link', uri: uri as UriString}],
  }
}

function labels(rt: RichText): string[] {
  return (rt.facets ?? []).map(f =>
    rt.unicodeText.slice(f.index.byteStart, f.index.byteEnd),
  )
}

describe('shortenLinks', () => {
  it('shortens links written out in full', () => {
    const text = `see ${LONG_URL} ok`
    const rt = shortenLinks(
      new RichText({text, facets: [linkOn(text, LONG_URL, LONG_URL)]}),
    )
    expect(rt.text).toBe('see example.com/a/really/lon... ok')
    expect(labels(rt)).toEqual(['example.com/a/really/lon...'])
  })

  it('keeps the facets after a multi-byte link text it cannot shorten', () => {
    const text = `${TIME_TEXT} ${LONG_URL}`
    const rt = shortenLinks(
      new RichText({
        text,
        facets: [
          linkOn(text, TIME_TEXT, 'https://example.com/t'),
          linkOn(text, LONG_URL, LONG_URL),
        ],
      }),
    )
    expect(rt.text).toBe(`${TIME_TEXT} example.com/a/really/lon...`)
    expect(labels(rt)).toEqual([TIME_TEXT, 'example.com/a/really/lon...'])
  })

  it('leaves the text of facets it is told to keep', () => {
    const label = 'https://docs.example.com/v1/migration-guide'
    const text = `${LONG_URL} ${label} ${LONG_URL}`
    const keep = linkOn(text, label, 'https://short.link/abc')
    const second = {
      ...linkOn(text, LONG_URL, LONG_URL),
      index: {
        byteStart: text.lastIndexOf(LONG_URL),
        byteEnd: text.length,
      },
    }
    const rt = shortenLinks(
      new RichText({
        text,
        facets: [linkOn(text, LONG_URL, LONG_URL), keep, second],
      }),
      [keep],
    )
    expect(rt.text).toBe(
      `example.com/a/really/lon... ${label} example.com/a/really/lon...`,
    )
    expect(labels(rt)).toEqual([
      'example.com/a/really/lon...',
      label,
      'example.com/a/really/lon...',
    ])
  })
})
