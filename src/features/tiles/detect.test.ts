import {
  findTileUris,
  isTileUri,
  parseTileUri,
  takeTileUri,
  tileUriFromInput,
  withoutTileUri,
} from './detect'

const DID = 'did:plc:izttpdp3l6vss5crelt5kcux'
const URI = `at://${DID}/ing.dasl.masl/3mcjwwoqjqs2v`

describe('parseTileUri', () => {
  it('parses a tile at-URI with a DID repo', () => {
    expect(parseTileUri(URI)).toEqual({
      uri: URI,
      repo: DID,
      rkey: '3mcjwwoqjqs2v',
    })
  })

  it('parses a handle repo and ignores surrounding whitespace', () => {
    expect(
      parseTileUri('  at://robin.berjon.com/ing.dasl.masl/abc-1.2 \n'),
    ).toEqual({
      uri: 'at://robin.berjon.com/ing.dasl.masl/abc-1.2',
      repo: 'robin.berjon.com',
      rkey: 'abc-1.2',
    })
  })

  it('rejects other collections, https URLs and partial URIs', () => {
    expect(parseTileUri(`at://${DID}/app.bsky.feed.post/3mcjwwoqjqs2v`)).toBe(
      undefined,
    )
    expect(parseTileUri(`at://${DID}/ing.dasl.masl`)).toBe(undefined)
    expect(parseTileUri(`at://${DID}/ing.dasl.masl/`)).toBe(undefined)
    expect(parseTileUri(`at://${DID}/ing.dasl.masl/x/y`)).toBe(undefined)
    expect(parseTileUri(`https://webtil.es/${DID}/ing.dasl.masl/x`)).toBe(
      undefined,
    )
    expect(parseTileUri(`${URI} and more`)).toBe(undefined)
    expect(isTileUri('')).toBe(false)
  })
})

describe('tileUriFromInput', () => {
  it('forgives whitespace, wrapping and trailing punctuation', () => {
    expect(tileUriFromInput(`  ${URI}\n`)).toBe(URI)
    expect(tileUriFromInput(`<${URI}>`)).toBe(URI)
    expect(tileUriFromInput(`"${URI}".`)).toBe(URI)
  })

  it('wants exactly one tile URI', () => {
    expect(tileUriFromInput('')).toBe(undefined)
    expect(tileUriFromInput('https://dasl.ing/')).toBe(undefined)
    expect(tileUriFromInput(`${URI} ${URI}`)).toBe(undefined)
    expect(
      tileUriFromInput(`at://${DID}/app.bsky.feed.post/3mcjwwoqjqs2v`),
    ).toBe(undefined)
  })
})

describe('findTileUris', () => {
  it('finds distinct tile URIs in text, without trailing punctuation', () => {
    const other = `at://${DID}/ing.dasl.masl/3other`
    expect(
      findTileUris(`Look at ${URI}. Also ${other}, and again ${URI}!`),
    ).toEqual([URI, other])
  })

  it('ignores non-tile at-URIs', () => {
    expect(
      findTileUris(`at://${DID}/app.bsky.feed.post/3mcjwwoqjqs2v`),
    ).toEqual([])
  })
})

describe('takeTileUri', () => {
  it('takes the tile out of the end of a sentence', () => {
    expect(takeTileUri(`Where would you send it? #mucat ${URI}`)).toEqual({
      uri: URI,
      text: 'Where would you send it? #mucat',
    })
  })

  it('closes the gap the address leaves, and keeps the punctuation', () => {
    expect(takeTileUri(`Play ${URI} with me`)).toEqual({
      uri: URI,
      text: 'Play with me',
    })
    expect(takeTileUri(`Play ${URI}. Then tell me.`)?.text).toBe(
      'Play. Then tell me.',
    )
  })

  it('keeps the lines around an address on a line of its own', () => {
    expect(takeTileUri(`First line\n${URI}\nLast line`)?.text).toBe(
      'First line\n\nLast line',
    )
    expect(takeTileUri(`  ${URI}  \nNext line`)?.text).toBe('\nNext line')
  })

  it('leaves nothing when the text is only the address', () => {
    expect(takeTileUri(` ${URI} `)).toEqual({uri: URI, text: ''})
  })

  it('leaves the rest of the text as it was', () => {
    expect(takeTileUri(`  Two spaces in.\n${URI} \n`)?.text).toBe(
      '  Two spaces in.\n\n',
    )
  })

  it('takes the first tile only', () => {
    const other = `at://${DID}/ing.dasl.masl/3other`
    expect(takeTileUri(`${URI} and ${other}`)).toEqual({
      uri: URI,
      text: `and ${other}`,
    })
  })

  it('is undefined for text that names no tile', () => {
    expect(takeTileUri('No tile here https://mu.social')).toBeUndefined()
    expect(
      takeTileUri(`at://${DID}/app.bsky.feed.post/3mcjwwoqjqs2v`),
    ).toBeUndefined()
  })
})

describe('withoutTileUri', () => {
  it('takes out the address it is given, not the first one', () => {
    const other = `at://${DID}/ing.dasl.masl/3other`
    expect(withoutTileUri(`${URI} and ${other}!`, other)).toBe(`${URI} and!`)
  })

  it('returns the text untouched when the address is not in it', () => {
    expect(withoutTileUri('Nothing to see', URI)).toBe('Nothing to see')
  })
})
