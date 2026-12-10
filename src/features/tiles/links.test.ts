import {router} from '#/routes'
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
    /* bsky.app is an app host whatever the brand, mu.social only for Mu. */
    const post = POST.replace('https://mu.social', 'https://bsky.app')
    const link = tileCardLink(post, 'https://tiles.mu.social')
    expect(isBskyAppUrl(post)).toBe(true)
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

  it('leaves the routes that start with a word of their own alone', () => {
    expect(router.matchPath('/apps')[0]).toBe('Apps')
    expect(router.matchPath('/profile/robin.berjon.com/post/abc')[0]).toBe(
      'PostThread',
    )
    expect(router.matchPath('/settings/app-passwords')[0]).toBe('AppPasswords')
    expect(router.matchPath('/starter-pack/app/abc')[0]).toBe('StarterPack')
  })
})

/* bsky.app is an app host whatever the brand, mu.social only for Mu. */
describe('tileUriFromAppLink', () => {
  it('names the tile a link to its page is for, by handle or by DID', () => {
    expect(
      tileUriFromAppLink('https://bsky.app/mu.social/app/3n3mp4jg26k2v'),
    ).toBe('at://mu.social/ing.dasl.masl/3n3mp4jg26k2v')
    expect(
      tileUriFromAppLink('https://bsky.app/did:plc:a/app/3n3mp4jg26k2v/'),
    ).toBe('at://did:plc:a/ing.dasl.masl/3n3mp4jg26k2v')
    expect(
      tileUriFromAppLink('https://bsky.app/did%3Aplc%3Aa/app/3n3?ref=x#top'),
    ).toBe('at://did:plc:a/ing.dasl.masl/3n3')
  })

  it('reads back the link a tile is shared by', () => {
    const path = makeTileAppLink(
      {did: 'did:plc:a', handle: 'robin.berjon.com'},
      'muni-apps-announce',
    )
    expect(tileUriFromAppLink(`https://bsky.app${path}`)).toBe(
      'at://robin.berjon.com/ing.dasl.masl/muni-apps-announce',
    )
  })

  it('is undefined for any other link', () => {
    for (const url of [
      'https://example.com/mu.social/app/3n3mp4jg26k2v',
      'https://bsky.app.example.com/mu.social/app/3n3mp4jg26k2v',
      'http://bsky.app/mu.social/app/3n3mp4jg26k2v',
      'https://bsky.app/profile/mu.social/post/3n3mp4jg26k2v',
      'https://bsky.app/mu.social/app/3n3mp4jg26k2v/more',
      'https://bsky.app/mu.social/app/',
      'https://bsky.app/mu.social/app/bad%20key',
      'https://bsky.app/%E0%A4%A/app/3n3',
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
        'https://bsky.app/intent/compose?text=Where%20next%3F%20%23mucat&at-uri=at%3A%2F%2Fdid%3Aplc%3Aa%2Fing.dasl.masl%2F3n3',
      ),
    ).toEqual({
      text: 'Where next? #mucat',
      atUri: 'at://did:plc:a/ing.dasl.masl/3n3',
    })
    expect(composeIntentFromLink('https://bsky.app/intent/compose/')).toEqual({
      text: null,
      atUri: null,
    })
  })

  it('passes on nothing else the link carries', () => {
    expect(
      composeIntentFromLink(
        'https://bsky.app/intent/compose?text=Hi&imageUris=file%3A%2F%2F%2Fx.jpg%7C1%7C1&videoUri=file%3A%2F%2F%2Fx.mp4%7C1%7C1',
      ),
    ).toEqual({text: 'Hi', atUri: null})
  })

  it('is undefined for any other link', () => {
    for (const url of [
      'https://example.com/intent/compose?text=Hi',
      'https://bsky.app.example.com/intent/compose?text=Hi',
      'http://bsky.app/intent/compose?text=Hi',
      'https://bsky.app/intent/verify-email?code=1',
      'https://bsky.app/intent/compose/more',
      'https://bsky.app/profile/mu.social',
      'not a link',
    ]) {
      expect(composeIntentFromLink(url)).toBeUndefined()
    }
  })
})
