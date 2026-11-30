import {describe, expect, it} from '@jest/globals'

import {coverUrl} from '../cover'

describe('coverUrl', () => {
  it('asks DW for a complete, smaller cover', () => {
    expect(coverUrl('https://static.dw.com/image/49379468_7.png', 56)).toBe(
      'https://static.dw.com/image/49379468_803.png',
    )
    expect(coverUrl('https://static.dw.com/image/49379468_7.png', 400)).toBe(
      'https://static.dw.com/image/49379468_804.png',
    )
  })

  it('asks the BBC for a smaller cover', () => {
    expect(
      coverUrl(
        'https://ichef.bbci.co.uk/images/ic/3000x3000/p0pc2j9y.jpg',
        104,
      ),
    ).toBe('https://ichef.bbci.co.uk/images/ic/640x640/p0pc2j9y.jpg')
  })

  it('sets the width tagesschau serves, keeping the other parameters', () => {
    expect(
      coverUrl(
        'https://images.tagesschau.de/image/abc/1x1-big/logo.jpg?overlay=x&width=3000',
        180,
      ),
    ).toBe(
      'https://images.tagesschau.de/image/abc/1x1-big/logo.jpg?overlay=x&width=640',
    )
  })

  it('leaves every other address alone', () => {
    const other = 'https://img.example.eu/cover.png?w=3000'
    expect(coverUrl(other, 56)).toBe(other)
    expect(coverUrl('not a url', 56)).toBe('not a url')
    expect(coverUrl(undefined, 56)).toBeUndefined()
    expect(coverUrl('https://static.dw.com/other/path.png', 56)).toBe(
      'https://static.dw.com/other/path.png',
    )
  })
})
