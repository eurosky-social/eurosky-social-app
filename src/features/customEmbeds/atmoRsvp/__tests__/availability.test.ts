import {XrpcResponseError} from '@atproto/lex'
import {moderateProfile, type ModerationOpts} from '@bsky/sdk/moderation'

import {isEventEmbedUnavailable} from '../availability'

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

const loaded = {hasRef: true, hasUnreadableRecord: false}

describe('isEventEmbedUnavailable', () => {
  it('shows the event once it and its host have loaded', () => {
    expect(
      isEventEmbedUnavailable({
        ...loaded,
        moderation: moderateProfile(
          {did: 'did:plc:host', handle: 'host.test'},
          opts,
        ),
      }),
    ).toBe(false)
  })

  it('waits while the host loads', () => {
    expect(isEventEmbedUnavailable(loaded)).toBe(false)
  })

  it.each([
    ['a network error', new TypeError('Network request failed')],
    ['a server error', new Error('Internal Server Error')],
    ['an unserved account', Object.create(XrpcResponseError.prototype)],
  ])('falls back to the link card on %s loading the host', (_name, error) => {
    expect(isEventEmbedUnavailable({...loaded, hostError: error})).toBe(true)
  })

  it('falls back when the event can’t be loaded or read', () => {
    expect(isEventEmbedUnavailable({...loaded, hasRef: false})).toBe(true)
    expect(
      isEventEmbedUnavailable({...loaded, eventError: new Error('x')}),
    ).toBe(true)
    expect(
      isEventEmbedUnavailable({...loaded, resolveError: new Error('x')}),
    ).toBe(true)
    expect(
      isEventEmbedUnavailable({...loaded, hasUnreadableRecord: true}),
    ).toBe(true)
  })

  it('falls back when the host is hidden from the viewer', () => {
    const moderation = moderateProfile(
      {
        did: 'did:plc:host',
        handle: 'host.test',
        viewer: {muted: true},
      },
      opts,
    )
    expect(isEventEmbedUnavailable({...loaded, moderation})).toBe(true)
  })
})
