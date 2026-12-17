import {router} from '#/routes'
import {isTileUri, parseSpaceTileUri} from './detect'
import {
  composeIntentFromLink,
  makeTileAppLink,
  tileCardLink,
  tileUriFromAppLink,
  tileUriFromAppRoute,
} from './links'

describe('tileCardLink', () => {
  const POST = 'https://mu.social/profile/robin.berjon.com/post/3n3krkaqt4s2y'

  it('leads to the post by way of the tiles host', () => {
    expect(tileCardLink(POST, 'https://tiles.mu.social')).toBe(
      'https://tiles.mu.social/profile/robin.berjon.com/post/3n3krkaqt4s2y',
    )
    expect(tileCardLink(POST, 'https://tiles.mu.social/')).toBe(
      'https://tiles.mu.social/profile/robin.berjon.com/post/3n3krkaqt4s2y',
    )
  })

  it('keeps a DID as it is written in the post address', () => {
    expect(
      tileCardLink(
        'https://mu.social/profile/did:plc:a/post/3n3',
        'https://tiles.mu.social',
      ),
    ).toBe('https://tiles.mu.social/profile/did:plc:a/post/3n3')
  })

  it('is not a link the apps take for one of their screens', () => {
    const {isBskyAppUrl, isExternalUrl} = jest.requireActual<
      typeof import('#/lib/strings/url-helpers')
    >('#/lib/strings/url-helpers')
    const link = tileCardLink(POST, 'https://tiles.mu.social')
    expect(isBskyAppUrl(POST)).toBe(true)
    expect(isBskyAppUrl(link)).toBe(false)
    expect(isExternalUrl(link)).toBe(true)
  })

  it('is the post itself where there is no tiles host, or a bad one', () => {
    expect(tileCardLink(POST, '')).toBe(POST)
    expect(tileCardLink(POST, 'not a url')).toBe(POST)
  })
})

describe('makeTileAppLink', () => {
  it('names the author by handle when there is a good one', () => {
    expect(
      makeTileAppLink({did: 'did:plc:a', handle: 'robin.berjon.com'}, 'bad'),
    ).toBe('/robin.berjon.com/app/bad')
  })

  it('falls back to the DID, colons and all', () => {
    expect(makeTileAppLink({did: 'did:plc:a'}, 'bad')).toBe(
      '/did:plc:a/app/bad',
    )
    expect(
      makeTileAppLink({did: 'did:plc:a', handle: 'handle.invalid'}, 'bad'),
    ).toBe('/did:plc:a/app/bad')
  })
})

describe('the TileApp route', () => {
  it('matches the links made for it, and gives the tile back', () => {
    for (const author of ['robin.berjon.com', 'did:plc:a']) {
      const [name, params] = router.matchPath(`/${author}/app/bad`)
      expect(name).toBe('TileApp')
      expect(params).toEqual({name: author, rkey: 'bad'})
      expect(tileUriFromAppRoute(params.name, params.rkey)).toBe(
        `at://${author}/ing.dasl.masl/bad`,
      )
    }
  })

  it('names a tile in a space by the space in its query', () => {
    const space = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games'
    const tile = `at:space/${space}/did:plc:a/ing.dasl.masl/bad`
    // As it is typed, and with everything in it escaped.
    for (const query of [space, encodeURIComponent(space)]) {
      const [name, params] = router.matchPath(
        `/did:plc:a/app/bad?space=${query}`,
      )
      expect(name).toBe('TileApp')
      expect(params).toEqual({name: 'did:plc:a', rkey: 'bad', space})
      expect(tileUriFromAppRoute(params.name, params.rkey, params.space)).toBe(
        tile,
      )
      expect(parseSpaceTileUri(tile)?.space).toBe(`at:space/${space}`)
    }
    // What the navigator writes to the address bar reads back the same.
    const written = router
      .matchName('TileApp')!
      .build({name: 'did:plc:a', rkey: 'bad', space})
    expect(router.matchPath(written)).toEqual([
      'TileApp',
      {name: 'did:plc:a', rkey: 'bad', space},
    ])
  })

  it('names no tile for a space that is none, and never the public one', () => {
    for (const space of [
      '',
      'games',
      'robin.berjon.com/ing.dasl.tiles/games',
    ]) {
      const uri = tileUriFromAppRoute('did:plc:a', 'bad', space)
      expect(parseSpaceTileUri(uri)).toBe(undefined)
      expect(isTileUri(uri)).toBe(false)
    }
    // An author by handle is no author in a space.
    expect(
      parseSpaceTileUri(
        tileUriFromAppRoute(
          'robin.berjon.com',
          'bad',
          'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games',
        ),
      ),
    ).toBe(undefined)
  })

  it('leaves the routes that start with a word of their own alone', () => {
    expect(router.matchPath('/apps')[0]).toBe('Apps')
    expect(router.matchPath('/profile/robin.berjon.com/post/abc')[0]).toBe(
      'PostThread',
    )
    expect(router.matchPath('/settings/app-passwords')[0]).toBe('AppPasswords')
    expect(router.matchPath('/starter-pack/app/abc')[0]).toBe('StarterPack')
  })
})

describe('tileUriFromAppLink', () => {
  it('names the tile a link to its page is for, by handle or by DID', () => {
    expect(
      tileUriFromAppLink('https://mu.social/mu.social/app/3n3mp4jg26k2v'),
    ).toBe('at://mu.social/ing.dasl.masl/3n3mp4jg26k2v')
    expect(
      tileUriFromAppLink('https://mu.social/did:plc:a/app/3n3mp4jg26k2v/'),
    ).toBe('at://did:plc:a/ing.dasl.masl/3n3mp4jg26k2v')
    expect(
      tileUriFromAppLink('https://mu.social/did%3Aplc%3Aa/app/3n3?ref=x#top'),
    ).toBe('at://did:plc:a/ing.dasl.masl/3n3')
  })

  it('is undefined for a link to a tile in a space', () => {
    expect(
      tileUriFromAppLink(
        'https://mu.social/did:plc:a/app/3n3?space=did:plc:aaaaaaaaaaaaaaaaaaaaaaaa/ing.dasl.tiles/games',
      ),
    ).toBe(undefined)
    expect(
      tileUriFromAppLink('https://mu.social/did:plc:a/app/3n3?space='),
    ).toBe(undefined)
  })

  it('reads back the link a tile is shared by', () => {
    const path = makeTileAppLink(
      {did: 'did:plc:a', handle: 'robin.berjon.com'},
      'muni-apps-announce',
    )
    expect(tileUriFromAppLink(`https://mu.social${path}`)).toBe(
      'at://robin.berjon.com/ing.dasl.masl/muni-apps-announce',
    )
  })

  it('is undefined for any other link', () => {
    for (const url of [
      'https://example.com/mu.social/app/3n3mp4jg26k2v',
      'https://mu.social.example.com/mu.social/app/3n3mp4jg26k2v',
      'http://mu.social/mu.social/app/3n3mp4jg26k2v',
      'https://mu.social/profile/mu.social/post/3n3mp4jg26k2v',
      'https://mu.social/mu.social/app/3n3mp4jg26k2v/more',
      'https://mu.social/mu.social/app/',
      'https://mu.social/mu.social/app/bad%20key',
      'https://mu.social/%E0%A4%A/app/3n3',
      'at://mu.social/ing.dasl.masl/3n3mp4jg26k2v',
      'not a link',
    ]) {
      expect(tileUriFromAppLink(url)).toBeUndefined()
    }
  })
})

describe('composeIntentFromLink', () => {
  it('reads the words and the at-URI of a link to our compose intent', () => {
    expect(
      composeIntentFromLink(
        'https://mu.social/intent/compose?text=Where%20next%3F%20%23mucat&at-uri=at%3A%2F%2Fdid%3Aplc%3Aa%2Fing.dasl.masl%2F3n3',
      ),
    ).toEqual({
      text: 'Where next? #mucat',
      atUri: 'at://did:plc:a/ing.dasl.masl/3n3',
    })
    expect(composeIntentFromLink('https://mu.social/intent/compose/')).toEqual({
      text: null,
      atUri: null,
    })
  })

  it('passes on nothing else the link carries', () => {
    expect(
      composeIntentFromLink(
        'https://mu.social/intent/compose?text=Hi&imageUris=file%3A%2F%2F%2Fx.jpg%7C1%7C1&videoUri=file%3A%2F%2F%2Fx.mp4%7C1%7C1',
      ),
    ).toEqual({text: 'Hi', atUri: null})
  })

  it('is undefined for any other link', () => {
    for (const url of [
      'https://example.com/intent/compose?text=Hi',
      'https://mu.social.example.com/intent/compose?text=Hi',
      'http://mu.social/intent/compose?text=Hi',
      'https://mu.social/intent/verify-email?code=1',
      'https://mu.social/intent/compose/more',
      'https://mu.social/profile/mu.social',
      'not a link',
    ]) {
      expect(composeIntentFromLink(url)).toBeUndefined()
    }
  })
})
