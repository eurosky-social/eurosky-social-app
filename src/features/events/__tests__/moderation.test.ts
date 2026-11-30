import {
  interpretLabelValueDefinition,
  type LabelPreference,
  moderateProfile,
  type ModerationOpts,
} from '@bsky/sdk/moderation'

import {type app} from '#/lexicons'
import {getEventEmbedThumb, getEventScreenModeration} from '../moderation'

const LABELER = 'did:plc:labeler'
const HOST = 'did:plc:host'

/** A labeler's own label: blurs content, not adult-only, like “scam”. */
const scam = interpretLabelValueDefinition(
  {
    identifier: 'scam',
    blurs: 'content',
    severity: 'alert',
    defaultSetting: 'warn',
    adultOnly: false,
    locales: [{lang: 'en', name: 'Scam', description: 'Scam'}],
  },
  LABELER,
)

function opts(labels: Record<string, LabelPreference> = {}): ModerationOpts {
  return {
    userDid: 'did:plc:viewer',
    prefs: {
      adultContentEnabled: false,
      labels: {},
      labelers: [{did: LABELER, labels}],
      mutedWords: [],
      hiddenPosts: [],
    },
    labelDefs: {[LABELER]: [scam]},
  }
}

function host(...vals: string[]): app.bsky.actor.defs.ProfileViewDetailed {
  return {
    did: HOST,
    handle: 'host.test',
    labels: vals.map(val => ({
      src: LABELER,
      uri: HOST,
      val,
      cts: '2026-01-01T00:00:00.000Z',
    })),
  }
}

describe('getEventScreenModeration', () => {
  it('hides the event when the viewer hides a non-adult content label', () => {
    const decision = moderateProfile(host('scam'), opts({scam: 'hide'}))
    // On its own, contentView would only alert.
    expect(decision.ui('contentView').blur).toBe(false)
    const {gate, alerts} = getEventScreenModeration(decision)
    expect(gate.blur).toBe(true)
    expect(alerts.alert).toBe(false)
  })

  it('warns about a non-adult content label set to warn', () => {
    const decision = moderateProfile(host('scam'), opts({scam: 'warn'}))
    const {gate, alerts} = getEventScreenModeration(decision)
    expect(gate.blur).toBe(false)
    expect(alerts.alert).toBe(true)
  })

  it('gates on labels that blur the screen, like !warn', () => {
    const decision = moderateProfile(host('!warn'), opts())
    expect(getEventScreenModeration(decision).gate.blur).toBe(true)
  })

  it('does nothing for an unlabelled host', () => {
    const {gate, alerts} = getEventScreenModeration(
      moderateProfile(host(), opts()),
    )
    expect(gate.blur || alerts.alert || alerts.inform).toBe(false)
  })
})

describe('getEventEmbedThumb', () => {
  const linkThumb = 'https://cdn.example/link.jpg'
  const recordThumb = 'https://cdn.example/record.jpg'

  it('waits for the host’s moderation', () => {
    expect(getEventEmbedThumb({linkThumb, recordThumb})).toBeUndefined()
  })

  it('shows no image at all when the host’s media is blurred', () => {
    const moderation = moderateProfile(host('porn'), opts())
    expect(moderation.ui('banner').blur).toBe(true)
    expect(
      getEventEmbedThumb({linkThumb, recordThumb, moderation}),
    ).toBeUndefined()
  })

  it('prefers the link card’s image, but not on our own links', () => {
    const moderation = moderateProfile(host(), opts())
    expect(getEventEmbedThumb({linkThumb, recordThumb, moderation})).toBe(
      linkThumb,
    )
    expect(
      getEventEmbedThumb({
        isBrandLink: true,
        linkThumb,
        recordThumb,
        moderation,
      }),
    ).toBe(recordThumb)
  })
})
