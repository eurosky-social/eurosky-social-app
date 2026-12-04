import {router} from '#/routes'
import {makeTileAppLink, tileCardLink, tileUriFromAppRoute} from './links'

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
