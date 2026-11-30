import {type ModerationOpts} from '@bsky/sdk/moderation'

import {type app} from '#/lexicons'
import {type EventsDiscoverPage, getEventsDiscoverItems} from '../discover'
import {type EventRecord} from '../types'

type Host = app.bsky.actor.defs.ProfileViewDetailed

const opts: ModerationOpts = {
  userDid: 'did:plc:viewer',
  prefs: {
    adultContentEnabled: false,
    labels: {},
    labelers: [],
    mutedWords: [],
    hiddenPosts: [],
  },
}

function host(name: string, extra: Partial<Host> = {}): Host {
  return {
    did: `did:plc:${name}`,
    handle: `${name}.test`,
    ...extra,
  }
}

function event(
  hostName: string,
  rkey: string,
  value: Record<string, unknown> = {name: `Event ${rkey}`},
): EventRecord {
  const did = `did:plc:${hostName}`
  return {
    uri: `at://${did}/community.lexicon.calendar.event/${rkey}`,
    cid: `cid-${rkey}`,
    did,
    rkey,
    value,
  }
}

function page(records: EventRecord[], hosts: Host[]): EventsDiscoverPage {
  return {records, hosts}
}

const NOW = new Date('2026-11-30T12:00:00Z')

function names(pages: EventsDiscoverPage[]) {
  return getEventsDiscoverItems(pages, opts, NOW).map(item => item.parsed.name)
}

describe('getEventsDiscoverItems', () => {
  it('lists events with their host, in order, across pages', () => {
    const items = getEventsDiscoverItems(
      [
        page([event('alice', '1'), event('bob', '2')], [host('alice')]),
        page([event('alice', '3')], [host('bob')]),
      ],
      opts,
      NOW,
    )
    expect(items.map(item => item.parsed.name)).toEqual([
      'Event 1',
      'Event 2',
      'Event 3',
    ])
    expect(items.map(item => item.host.handle)).toEqual([
      'alice.test',
      'bob.test',
      'alice.test',
    ])
  })

  it('drops events whose host the AppView does not serve', () => {
    expect(
      names([page([event('gone', '1'), event('alice', '2')], [host('alice')])]),
    ).toEqual(['Event 2'])
  })

  it.each([
    ['blocked by the viewer', {blocking: 'at://did:plc:viewer/block/1'}],
    ['blocking the viewer', {blockedBy: true}],
    ['muted by the viewer', {muted: true}],
  ])('drops events of a host %s', (_name, viewer) => {
    expect(
      names([
        page(
          [event('alice', '1'), event('bob', '2')],
          [host('alice', {viewer} as Partial<Host>), host('bob')],
        ),
      ]),
    ).toEqual(['Event 2'])
  })

  it('drops events of a host hidden by a label', () => {
    const hidden = host('alice', {
      labels: [
        {
          src: 'did:plc:alice',
          uri: 'did:plc:alice',
          val: '!hide',
          cts: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    // A self-applied `!hide` is not honoured; one from a labeler would be.
    expect(names([page([event('alice', '1')], [hidden])])).toEqual(['Event 1'])

    const takenDown = host('bob', {
      labels: [
        {
          src: 'did:plc:labeler',
          uri: 'did:plc:bob',
          val: '!hide',
          cts: '2026-01-01T00:00:00.000Z',
        },
      ],
    })
    const withLabeler: ModerationOpts = {
      ...opts,
      prefs: {
        ...opts.prefs,
        labelers: [{did: 'did:plc:labeler', labels: {}}],
      },
    }
    expect(
      getEventsDiscoverItems(
        [page([event('bob', '1')], [takenDown])],
        withLabeler,
        NOW,
      ),
    ).toEqual([])
  })

  it('drops events of a host with a warning label', () => {
    const label = (val: string) =>
      ({
        src: 'did:plc:labeler',
        uri: 'did:plc:alice',
        val,
        cts: '2026-01-01T00:00:00.000Z',
      }) as NonNullable<Host['labels']>[number]
    const withLabeler: ModerationOpts = {
      ...opts,
      prefs: {
        ...opts.prefs,
        labelers: [{did: 'did:plc:labeler', labels: {}}],
      },
    }
    // `!warn` blurs in lists without filtering.
    expect(
      getEventsDiscoverItems(
        [
          page(
            [event('alice', '1'), event('bob', '2')],
            [host('alice', {labels: [label('!warn')]}), host('bob')],
          ),
        ],
        withLabeler,
        NOW,
      ).map(item => item.parsed.name),
    ).toEqual(['Event 2'])
  })

  it('drops cancelled events and records it cannot read', () => {
    expect(
      names([
        page(
          [
            event('alice', '1', {
              name: 'Off',
              status: 'community.lexicon.calendar.event#cancelled',
            }),
            event('alice', '2', {description: 'no name'}),
            event('alice', '3'),
          ],
          [host('alice')],
        ),
      ]),
    ).toEqual(['Event 3'])
  })

  it('drops events that are over, and marks those under way', () => {
    const items = getEventsDiscoverItems(
      [
        page(
          [
            event('alice', '1', {
              name: 'Over',
              startsAt: '2026-11-30T06:00:00Z',
              endsAt: '2026-11-30T08:00:00Z',
            }),
            event('alice', '2', {
              name: 'Over, by the assumed length',
              startsAt: '2026-11-30T07:00:00Z',
            }),
            event('alice', '3', {
              name: 'Under way',
              startsAt: '2026-11-30T06:00:00Z',
              endsAt: '2026-12-01T06:00:00Z',
            }),
            event('alice', '4', {
              name: 'Tonight',
              startsAt: '2026-11-30T19:00:00Z',
            }),
            event('alice', '5', {name: 'No date'}),
          ],
          [host('alice')],
        ),
      ],
      opts,
      NOW,
    )
    expect(items.map(item => [item.parsed.name, item.phase])).toEqual([
      ['Under way', 'ongoing'],
      ['Tonight', 'upcoming'],
      ['No date', undefined],
    ])
  })

  it('drops records whose URI is not an event’s AT-URI', () => {
    const bad = {...event('alice', '1'), uri: 'at://did:foo/x/1'}
    const mismatched = {...event('alice', '2'), rkey: '..'}
    expect(
      names([page([bad, mismatched, event('alice', '3')], [host('alice')])]),
    ).toEqual(['Event 3'])
  })

  it('lists an event once when pages overlap', () => {
    expect(
      names([
        page([event('alice', '1'), event('alice', '2')], [host('alice')]),
        page([event('alice', '2'), event('alice', '3')], [host('alice')]),
      ]),
    ).toEqual(['Event 1', 'Event 2', 'Event 3'])
  })
})
