import {BRAND} from '#/config/brand'
import {router} from '#/routes'
import {
  getEventShareUrl,
  makeEventLink,
  makeEventUri,
  parseEventUrl,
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
  it('routes the RSVP list of an event', () => {
    expect(router.matchPath('/events/alice.test/3kxyz/rsvps')).toEqual([
      'EventRsvps',
      {name: 'alice.test', rkey: '3kxyz'},
    ])
  })
})

describe('makeEventUri', () => {
  it('builds the AT-URI of the event record', () => {
    expect(makeEventUri('did:plc:abc', '3kxyz')).toBe(
      'at://did:plc:abc/community.lexicon.calendar.event/3kxyz',
    )
  })
})
