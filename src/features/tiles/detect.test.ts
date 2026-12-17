import {
  findTileUris,
  isSpaceTileUri,
  isTileUri,
  parseSpaceTileUri,
  parseTileUri,
  spaceTileUriFromInput,
  takeTileUri,
  tileUriDid,
  tileUriFromInput,
  withoutTileUri,
} from './detect'

const DID = 'did:plc:izttpdp3l6vss5crelt5kcux'
const URI = `at://${DID}/ing.dasl.masl/3mcjwwoqjqs2v`
// The same author's tile of the same key, in a space of someone else's.
const SPACE = 'at:space/did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games'
const SPACE_URI = `${SPACE}/${DID}/ing.dasl.masl/3mcjwwoqjqs2v`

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

describe('parseSpaceTileUri', () => {
  it('parses the address of a tile in a space', () => {
    expect(parseSpaceTileUri(`  ${SPACE_URI}\n`)).toEqual({
      uri: SPACE_URI,
      space: SPACE,
      repo: DID,
      rkey: '3mcjwwoqjqs2v',
    })
    expect(isSpaceTileUri(SPACE_URI)).toBe(true)
  })

  it('takes a space of any type, and an author by did:web', () => {
    const uri =
      'at:space/did:web:example.com/com.example.forum/3k2a/did:web:author.example/ing.dasl.masl/bad'
    expect(parseSpaceTileUri(uri)?.repo).toBe('did:web:author.example')
  })

  it('refuses a space by itself, another collection, and handles', () => {
    for (const not of [
      SPACE,
      `${SPACE}/${DID}/app.bsky.feed.post/3mcjwwoqjqs2v`,
      `${SPACE}/robin.berjon.com/ing.dasl.masl/3mcjwwoqjqs2v`,
      `at:space/robin.berjon.com/ing.dasl.tiles/games/${DID}/ing.dasl.masl/x`,
      `${SPACE_URI}/more`,
      `${SPACE_URI}?cid=bafy`,
      URI,
      'https://mu.social/',
      '',
    ]) {
      expect(parseSpaceTileUri(not)).toBe(undefined)
      expect(isSpaceTileUri(not)).toBe(false)
    }
  })
})

describe('a tile in a space, where a public tile is looked for', () => {
  it('is no public tile: its parts are never read as one', () => {
    expect(parseTileUri(SPACE_URI)).toBe(undefined)
    expect(isTileUri(SPACE_URI)).toBe(false)
  })

  it('makes no pointer mu acts on', () => {
    expect(tileUriDid(URI)).toBe(DID)
    expect(tileUriDid(SPACE_URI)).toBe(undefined)
  })

  it('is not taken out of text on its way into a post', () => {
    expect(findTileUris(`Play ${SPACE_URI} with me`)).toEqual([])
    expect(takeTileUri(`Play ${SPACE_URI} with me`)).toBeUndefined()
  })

  it('is told apart from no address at all in a field', () => {
    expect(tileUriFromInput(SPACE_URI)).toBe(undefined)
    expect(spaceTileUriFromInput(` <${SPACE_URI}>. `)).toBe(SPACE_URI)
    expect(spaceTileUriFromInput(URI)).toBe(undefined)
    expect(spaceTileUriFromInput('hello')).toBe(undefined)
  })
})
