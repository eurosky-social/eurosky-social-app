import {BRAND} from '#/config/brand'
import {router} from '#/routes'
import {
  getEventImageUrl,
  getEventShareUrl,
  isValidEventActor,
  makeEventLink,
  makeEventUri,
  parseEventUri,
  parseEventUrl,
  toEventRef,
  toEventRefFromRoute,
} from '../links'

const host = `https://${BRAND.web.hosts[0]}`

describe('parseEventUrl', () => {
  it('reads atmo.rsvp links', () => {
    expect(parseEventUrl('https://atmo.rsvp/p/alice.test/e/3kxyz')).toEqual({
      actor: 'alice.test',
      rkey: '3kxyz',
    })
    expect(
      parseEventUrl('https://atmo.rsvp/p/did%3Aplc%3Aabc/e/3kxyz?ref=x#top'),
    ).toEqual({actor: 'did:plc:abc', rkey: '3kxyz'})
  })

  it('reads Smoke Signal links', () => {
    expect(
      parseEventUrl('https://smokesignal.events/did:plc:abc/3kxyz'),
    ).toEqual({actor: 'did:plc:abc', rkey: '3kxyz'})
    expect(
      parseEventUrl('https://www.smokesignal.events/alice.test/3kxyz/'),
    ).toEqual({actor: 'alice.test', rkey: '3kxyz'})
  })

  it('reads links to our own event pages', () => {
    expect(parseEventUrl(`${host}/events/alice.test/3kxyz`)).toEqual({
      actor: 'alice.test',
      rkey: '3kxyz',
      isBrandLink: true,
    })
    expect(parseEventUrl(`${host}/events/did:plc:abc/3kxyz/?x=1`)).toEqual({
      actor: 'did:plc:abc',
      rkey: '3kxyz',
      isBrandLink: true,
    })
  })

  it.each([
    `${host}/events`,
    `${host}/events/alice.test/3kxyz/rsvps`,
    `${host}/profile/alice.test/post/3kxyz`,
    'https://example.com/events/alice.test/3kxyz',
    'https://atmo.rsvp/p/alice.test',
    'https://atmo.rsvp/p/about/e/3kxyz',
    'https://smokesignal.events/static/logo.png',
    'https://smokesignal.events/alice.test/3kxyz/edit',
    'https://atmo.rsvp/p/alice.test/e/bad%20rkey',
    'https://atmo.rsvp/p/alice.test/e/%E0%A4%A',
    'ftp://atmo.rsvp/p/alice.test/e/3kxyz',
    // Actors and record keys that can't go into an AT-URI.
    'https://atmo.rsvp/p/did:foo/e/1',
    'https://smokesignal.events/did:foo/1',
    `${host}/events/did:foo/1`,
    'https://atmo.rsvp/p/did:web:127.0.0.1%253A8080/e/1',
    'https://atmo.rsvp/p/did:web:evil.com%2F..%2Ffoo/e/1',
    'https://atmo.rsvp/p/did:key:z6Mk/e/1',
    'https://atmo.rsvp/p/alice.test/e/..',
    'https://atmo.rsvp/p/alice.test/e/.',
    'https://atmo.rsvp/p/alice.test/e/%2E%2E',
    'https://atmo.rsvp/p/alice.test/e/a%2Fb',
    'https://atmo.rsvp/p/not_a_handle.test/e/1',
    'not a url',
    '',
  ])('ignores %p', url => {
    expect(parseEventUrl(url)).toBeUndefined()
  })
})

describe('makeEventLink', () => {
  const event = {did: 'did:plc:abc', rkey: '3kxyz'}

  it('opens the event screen', () => {
    expect(router.matchPath(makeEventLink(event))).toEqual([
      'Event',
      {name: 'did:plc:abc', rkey: '3kxyz'},
    ])
    expect(router.matchPath(makeEventLink(event, 'alice.test'))).toEqual([
      'Event',
      {name: 'alice.test', rkey: '3kxyz'},
    ])
  })

  it('uses the DID for an invalid handle', () => {
    expect(makeEventLink(event, 'handle.invalid')).toBe(makeEventLink(event))
  })

  it('round-trips through a shared link', () => {
    const url = getEventShareUrl(event, 'alice.test')
    expect(url).toBe(`${host}/events/alice.test/3kxyz`)
    expect(parseEventUrl(url)).toEqual({
      actor: 'alice.test',
      rkey: '3kxyz',
      isBrandLink: true,
    })
    expect(parseEventUrl(getEventShareUrl(event))).toMatchObject({
      actor: 'did:plc:abc',
    })
  })
})

describe('event routes', () => {
  it('reads percent-encoded params', () => {
    const [, params] = router.matchPath(
      '/events/did%3Aplc%3A3xewinw4wtimo2lqfy5fm5sw/3mw74r4r3gsej',
    )
    expect(toEventRefFromRoute(params.name, params.rkey)).toEqual({
      actor: 'did:plc:3xewinw4wtimo2lqfy5fm5sw',
      rkey: '3mw74r4r3gsej',
    })
    expect(toEventRefFromRoute('alice.test', '3k%7Exyz')).toEqual({
      actor: 'alice.test',
      rkey: '3k~xyz',
    })
  })

  it.each([
    ['alice.test', '%E0%A4%A'],
    ['alice.test', 'a%2Fb'],
    ['alice.test', '%2E%2E'],
    ['did%3Aweb%3A127.0.0.1%253A8080', '1'],
    ['did%3Afoo', '1'],
  ])('rejects %p / %p', (name, rkey) => {
    expect(toEventRefFromRoute(name, rkey)).toBeUndefined()
  })

  it('routes the RSVP list of an event', () => {
    expect(router.matchPath('/events/alice.test/3kxyz/rsvps')).toEqual([
      'EventRsvps',
      {name: 'alice.test', rkey: '3kxyz'},
    ])
  })
})

describe('getEventImageUrl', () => {
  const cid = 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7ru'

  it('points at the image CDN', () => {
    expect(getEventImageUrl('did:plc:abc', cid, 'feed_thumbnail')).toMatch(
      new RegExp(`/img/feed_thumbnail/plain/did:plc:abc/${cid}@jpeg$`),
    )
  })

  it.each([
    ['did:plc:abc', '../../did:plc:other/bafkreiother@jpeg#'],
    ['did:plc:abc', `${cid}?x=1`],
    ['did:plc:abc/../x', cid],
    ['alice.test', cid],
  ])('won’t build one from %p / %p', (did, badCid) => {
    expect(getEventImageUrl(did, badCid)).toBeUndefined()
  })
})

describe('makeEventUri', () => {
  it('builds the AT-URI of the event record', () => {
    expect(makeEventUri('did:plc:abc', '3kxyz')).toBe(
      'at://did:plc:abc/community.lexicon.calendar.event/3kxyz',
    )
  })
})

describe('toEventRef', () => {
  it('accepts handles and did:plc and did:web DIDs', () => {
    expect(toEventRef('alice.test', '3kxyz')).toEqual({
      actor: 'alice.test',
      rkey: '3kxyz',
    })
    expect(toEventRef('did:plc:abc', 'self')).toBeDefined()
    expect(toEventRef('did:web:example.com', 'a.b:c~d')).toBeDefined()
  })

  it.each([
    ['did:foo', '1'],
    ['did:web:127.0.0.1%3A8080', '1'],
    ['did:web:evil.com/../foo', '1'],
    ['did:key:z6Mk', '1'],
    ['about', '1'],
    ['alice.test', '.'],
    ['alice.test', '..'],
    ['alice.test', 'a/b'],
    ['alice.test', ''],
    ['alice.test', 'x'.repeat(513)],
  ])('rejects %p / %p', (actor, rkey) => {
    expect(toEventRef(actor, rkey)).toBeUndefined()
  })

  it('only takes actors that make a valid AT-URI', () => {
    expect(isValidEventActor('did:web:127.0.0.1%3A8080')).toBe(false)
    expect(isValidEventActor('did:plc:abc')).toBe(true)
  })
})

describe('parseEventUri', () => {
  it('reads the host and record key', () => {
    expect(parseEventUri(makeEventUri('did:plc:abc', '3kxyz'))).toEqual({
      did: 'did:plc:abc',
      rkey: '3kxyz',
    })
  })

  it.each([
    makeEventUri('did:foo', '1'),
    makeEventUri('did:web:127.0.0.1%3A8080', '1'),
    makeEventUri('did:web:evil.com/../foo', '1'),
    makeEventUri('alice.test', '1'),
    makeEventUri('did:plc:abc', '..'),
    'at://did:plc:abc/app.bsky.feed.post/1',
    'at://did:plc:abc/community.lexicon.calendar.event/1/2',
    'not a uri',
    '',
  ])('returns undefined, without throwing, for %p', uri => {
    expect(parseEventUri(uri)).toBeUndefined()
  })
})
