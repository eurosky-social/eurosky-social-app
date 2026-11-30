import {
  asWebUrl,
  getPlaceLabel,
  MAX_DESCRIPTION_LENGTH,
  MAX_LINKS,
  MAX_NAME_LENGTH,
  MAX_PLACE_LENGTH,
  parseEvent,
} from '../record'

const TOKEN = 'community.lexicon.calendar.event#'

const CID_A = 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7ra'
const CID_B = 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7rb'
const CID_C = 'bafkreibmegvwjwelv63k2khvaystnkhyd2ugo7xkfnuxwm6bc2k72us7rc'

describe('parseEvent', () => {
  it('needs nothing but a name', () => {
    expect(parseEvent({name: ' Meetup '})).toEqual({
      name: 'Meetup',
      description: undefined,
      startsAt: undefined,
      endsAt: undefined,
      timezone: undefined,
      mode: undefined,
      status: undefined,
      placeName: undefined,
      address: undefined,
      onlineUrl: undefined,
      links: [],
      image: undefined,
    })
  })

  it.each([undefined, null, 'text', [], {}, {name: ''}, {name: 42}])(
    'rejects %p',
    value => {
      expect(parseEvent(value)).toBeUndefined()
    },
  )

  it('drops malformed fields instead of failing the event', () => {
    const event = parseEvent({
      name: 'Meetup',
      description: {},
      startsAt: {},
      endsAt: 'not a date',
      timezone: 'Mars/Olympus',
      mode: `${TOKEN}underwater`,
      status: 7,
      locations: 'Amsterdam',
      uris: [null, {uri: 'javascript:alert(1)'}, {uri: 'mailto:a@b.c'}, 'x'],
      media: [{role: 'banner'}, {content: {mimeType: 'image/png'}}],
    })
    expect(event).toMatchObject({name: 'Meetup', links: []})
    expect(event?.startsAt).toBeUndefined()
    expect(event?.endsAt).toBeUndefined()
    expect(event?.timezone).toBeUndefined()
    expect(event?.mode).toBeUndefined()
    expect(event?.status).toBeUndefined()
    expect(event?.image).toBeUndefined()
  })

  it('reads times, timezone, mode and status', () => {
    const event = parseEvent({
      name: 'Meetup',
      startsAt: '2026-12-04T17:00:00.000Z',
      endsAt: '2026-12-04T20:00:00.000Z',
      timezone: 'Europe/Amsterdam',
      mode: `${TOKEN}hybrid`,
      status: `${TOKEN}cancelled`,
    })
    expect(event?.startsAt?.toISOString()).toBe('2026-12-04T17:00:00.000Z')
    expect(event?.endsAt?.toISOString()).toBe('2026-12-04T20:00:00.000Z')
    expect(event?.timezone).toBe('Europe/Amsterdam')
    expect(event?.mode).toBe('hybrid')
    expect(event?.status).toBe('cancelled')
  })

  it('ignores an end that is not after the start', () => {
    const start = '2026-12-04T17:00:00.000Z'
    expect(
      parseEvent({name: 'x', startsAt: start, endsAt: start})?.endsAt,
    ).toBeUndefined()
    expect(
      parseEvent({name: 'x', startsAt: start, endsAt: '2026-12-03T17:00:00Z'})
        ?.endsAt,
    ).toBeUndefined()
    expect(
      parseEvent({name: 'x', endsAt: '2026-12-03T17:00:00Z'})?.endsAt,
    ).toBeUndefined()
  })

  it('reads the venue and its address from the locations', () => {
    const event = parseEvent({
      name: 'Meetup',
      locations: [
        {
          $type: 'community.lexicon.calendar.event#uri',
          uri: 'at://did:plc:abc/pub.techne.draft.place/1',
          name: 'A place record',
        },
        {
          $type: 'community.lexicon.location.geo',
          latitude: '41.4',
          longitude: '-70.5',
        },
        {
          $type: 'community.lexicon.location.address',
          name: 'Museum',
          street: '151 Lagoon Pond Road',
          locality: 'Tisbury',
          region: 'MA',
          country: 'US',
        },
      ],
    })
    expect(event?.placeName).toBe('A place record')
    expect(event?.address).toBe('151 Lagoon Pond Road, Tisbury, MA, US')
    expect(event?.onlineUrl).toBeUndefined()
    expect(event?.links).toEqual([])
  })

  it('does not repeat the venue name in the address', () => {
    const event = parseEvent({
      name: 'Deadline',
      locations: [
        {
          $type: 'community.lexicon.location.address',
          name: 'Boulder',
          locality: 'Boulder',
          region: 'CO',
          country: 'US',
        },
      ],
    })
    expect(event?.placeName).toBe('Boulder')
    expect(event?.address).toBe('CO, US')
    expect(getPlaceLabel(event!)).toBe('Boulder')
  })

  it('falls back to the address as the place label', () => {
    const event = parseEvent({
      name: 'Meetup',
      locations: [
        {
          $type: 'community.lexicon.location.address',
          street: 'Oudeschans 16',
          locality: 'Amsterdam',
          country: 'Nederland',
        },
      ],
    })
    expect(event?.placeName).toBeUndefined()
    expect(getPlaceLabel(event!)).toBe('Oudeschans 16, Amsterdam, Nederland')
  })

  it('takes where to join an online event from a location, then a link', () => {
    const fromLocation = parseEvent({
      name: 'Call',
      mode: `${TOKEN}virtual`,
      locations: [{uri: 'https://meet.example/room', name: 'Room'}],
      uris: [{uri: 'https://example.com', name: 'Website'}],
    })
    expect(fromLocation?.onlineUrl).toBe('https://meet.example/room')
    expect(fromLocation?.links).toEqual([
      {uri: 'https://example.com/', name: 'Website'},
    ])

    const fromLink = parseEvent({
      name: 'Call',
      mode: `${TOKEN}virtual`,
      uris: [
        {uri: 'https://stream.example/live'},
        {uri: 'https://example.com'},
      ],
    })
    expect(fromLink?.onlineUrl).toBe('https://stream.example/live')
    expect(fromLink?.links).toEqual([
      {uri: 'https://example.com/', name: undefined},
    ])
  })

  it('keeps links as links for an in-person event', () => {
    const event = parseEvent({
      name: 'Meetup',
      mode: `${TOKEN}inperson`,
      uris: [
        {uri: 'https://example.com/tickets', name: 'Tickets'},
        {uri: 'https://example.com/tickets', name: 'Again'},
        {uri: 'https://example.com', name: ''},
      ],
    })
    expect(event?.onlineUrl).toBeUndefined()
    expect(event?.links).toEqual([
      {uri: 'https://example.com/tickets', name: 'Tickets'},
      {uri: 'https://example.com/', name: undefined},
    ])
  })

  it('picks the banner, then the thumbnail, then the first image', () => {
    const image = (role: string | undefined, cid: string) => ({
      role,
      alt: `alt ${cid}`,
      content: {$type: 'blob', ref: {$link: cid}, mimeType: 'image/png'},
      aspect_ratio: {width: 1000, height: 500},
    })
    const video = {
      role: 'banner',
      content: {ref: {$link: 'video'}, mimeType: 'video/mp4'},
    }

    expect(
      parseEvent({
        name: 'x',
        media: [video, image(undefined, CID_A), image('thumbnail', CID_B)],
      })?.image,
    ).toEqual({
      cid: CID_B,
      alt: `alt ${CID_B}`,
      aspectRatio: 2,
      isBanner: false,
    })
    expect(
      parseEvent({
        name: 'x',
        media: [image('thumbnail', CID_B), image('banner', CID_C)],
      })?.image,
    ).toMatchObject({cid: CID_C, isBanner: true})
    expect(
      parseEvent({name: 'x', media: [video, image('other', CID_A)]})?.image
        ?.cid,
    ).toBe(CID_A)
  })

  it.each([
    [{width: 0, height: 'tall'}],
    [{width: Infinity, height: Infinity}],
    [{width: 1e308, height: 1e-308}],
    [{width: 1, height: 1e308 * 10}],
    [{width: -2, height: 1}],
  ])('ignores an impossible aspect ratio: %p', aspect_ratio => {
    const event = parseEvent({
      name: 'x',
      media: [
        {content: {ref: {$link: CID_A}, mimeType: 'image/jpeg'}, aspect_ratio},
      ],
    })
    expect(event?.image).toEqual({
      cid: CID_A,
      alt: undefined,
      aspectRatio: undefined,
      isBanner: false,
    })
  })

  it.each([
    '../../did:plc:other/bafkreiother@jpeg#',
    'bafkrei?x=1',
    'bafkrei/abc',
    'not a cid',
    '',
  ])('ignores an image whose CID is %p', cid => {
    expect(
      parseEvent({
        name: 'x',
        media: [{content: {ref: {$link: cid}, mimeType: 'image/png'}}],
      })?.image,
    ).toBeUndefined()
  })

  it('caps the length of text and the number of links', () => {
    const event = parseEvent({
      name: 'n'.repeat(10000),
      description: 'd'.repeat(500000),
      locations: [{name: 'p'.repeat(10000)}],
      uris: Array.from({length: 5000}, (_, i) => ({
        uri: `https://example.com/${i}`,
      })),
    })!
    expect(event.name.length).toBeLessThanOrEqual(MAX_NAME_LENGTH + 1)
    expect(event.name.endsWith('…')).toBe(true)
    expect(event.description!.length).toBeLessThanOrEqual(
      MAX_DESCRIPTION_LENGTH + 1,
    )
    expect(event.placeName!.length).toBeLessThanOrEqual(MAX_PLACE_LENGTH + 1)
    expect(event.links).toHaveLength(MAX_LINKS)
  })

  it('does not cut an emoji in half', () => {
    const name = `${'n'.repeat(MAX_NAME_LENGTH - 1)}😀`
    const parsed = parseEvent({name: `${name}tail`})!.name
    expect(parsed).toBe(`${'n'.repeat(MAX_NAME_LENGTH - 1)}…`)
  })
})

describe('asWebUrl', () => {
  it('returns the URL as it will be opened', () => {
    expect(asWebUrl('https://exa\nmple.com/a\tb')).toBe(
      'https://example.com/ab',
    )
    expect(asWebUrl(' HTTPS://Example.com ')).toBe('https://example.com/')
  })

  it.each(['javascript:alert(1)', 'ftp://example.com', 'nope', 3])(
    'rejects %p',
    value => {
      expect(asWebUrl(value)).toBeUndefined()
    },
  )
})
