import {type Client} from '@atproto/lex'
import {type UriString} from '@atproto/syntax'
import {type Facet, RichText, UnicodeString} from '@bsky/sdk/richtext'

import {
  composerReducer,
  createComposerState,
} from '#/view/com/composer/state/composer'
import {com} from '#/lexicons'
import {editPost} from '../index'

jest.mock('#/logger', () => ({logger: {error: jest.fn(), warn: jest.fn()}}))
/*
 * EUROSKY: the checks a tile post goes through before it is written. No post
 * here carries a tile, and the real modules pull the session state in.
 */
jest.mock('#/features/tiles/author', () => ({fetchIsTrustedTile: jest.fn()}))
jest.mock('#/features/tiles/permissions', () => ({
  UntrustedTileAuthorError: class extends Error {},
}))
jest.mock('#/features/tiles/policy', () => ({
  fetchTilesPaused: jest.fn(),
  TilesPausedError: class extends Error {},
}))
jest.mock('#/state/gallery', () => ({
  compressImage: jest.fn(),
  createInitialImages: jest.fn(),
}))
jest.mock('#/state/queries/resolve-link', () => ({
  fetchResolveGifQuery: jest.fn(),
  fetchResolveLinkQuery: jest.fn(),
}))
jest.mock('#/state/queries/postgate/util', () => ({
  createPostgateRecord: jest.fn(() => ({})),
}))
jest.mock('#/state/queries/threadgate', () => ({
  createThreadgateRecord: jest.fn(),
  threadgateAllowUISettingToAllowRecordValue: jest.fn(),
  threadgateRecordToAllowUISetting: jest.fn(() => []),
}))

const ME = 'did:plc:alice'
const URI = `at://${ME}/app.bsky.feed.post/3mqzrvi4gh22n`
const FULL_URL = 'https://secrets.atmo.social/davidterterian.bsky.social'
const SHORT_URL = 'secrets.atmo.social/davidterteri...'
const TIME_URL = 'https://mu.social/profile/did:plc:bob/post/3lvideo?t=42'
const TIME_TEXT = '▶︎ 0:42'

function facetOn(
  text: string,
  label: string,
  feature: Facet['features'][number],
): Facet {
  const byteStart = new UnicodeString(text.slice(0, text.indexOf(label))).length
  return {
    index: {byteStart, byteEnd: byteStart + new UnicodeString(label).length},
    features: [feature],
  }
}

function link(uri: string): Facet['features'][number] {
  return {$type: 'app.bsky.richtext.facet#link', uri: uri as UriString}
}

/** Each facet of a written record as the text it covers and its target. */
function targets({text, facets}: {text: string; facets?: Facet[]}) {
  const unicode = new UnicodeString(text)
  return (facets ?? []).map(f => {
    const feature = f.features[0] as {uri?: string; did?: string; tag?: string}
    return [
      unicode.slice(f.index.byteStart, f.index.byteEnd),
      feature.uri ?? feature.did ?? feature.tag,
    ]
  })
}

/**
 * Opens `record` in the composer, applies each text the user typed in turn,
 * and saves it as the composer does. Returns the record written.
 */
async function edit(
  record: {text: string; facets?: Facet[]},
  ...typed: ((text: string) => string)[]
) {
  const call = jest.fn((method: unknown, _params?: unknown) => {
    if (method === com.atproto.repo.getRecord) {
      return Promise.resolve({
        uri: URI,
        value: {
          $type: 'app.bsky.feed.post',
          createdAt: '2026-07-19T22:03:48.931Z',
          ...record,
        },
      })
    }
    if (method === com.atproto.repo.applyWrites) return Promise.resolve({})
    // handle resolution for mentions
    return Promise.resolve({did: 'did:plc:resolved'})
  })
  const client = {assertDid: ME, call} as unknown as Client

  let state = createComposerState({
    initText: undefined,
    initExternalUri: undefined,
    initEditPost: {uri: URI, ...record},
    initMention: undefined,
    initImageUris: undefined,
    initQuoteUri: undefined,
    initInteractionSettings: undefined,
  })
  for (const change of typed) {
    const post = state.thread.posts[0]
    // As the text inputs do on every change.
    const richtext = new RichText({text: change(post.richtext.text)})
    richtext.detectFacetsWithoutResolution()
    state = composerReducer(state, {
      type: 'update_post',
      postId: post.id,
      postAction: {type: 'update_richtext', richtext},
    })
  }
  await editPost(client, client, {
    uri: URI,
    richtext: state.thread.posts[0].richtext,
    keptFacets: state.editPost!.keptFacets,
  })

  const [, params] = call.mock.calls.find(
    ([method]) => method === com.atproto.repo.applyWrites,
  )!
  const writes = (params as com.atproto.repo.applyWrites.$InputBody).writes
  return (writes[1] as unknown as {value: {text: string; facets?: Facet[]}})
    .value
}

describe('editPost', () => {
  // https://github.com/eurosky-social/eurosky-social-app/issues/161
  it('keeps the full address of a shortened link', async () => {
    const text = `@davidterterian.bsky.social predicted it 5 months ago but now one could unlock it until now:\n\n${SHORT_URL}`
    const written = await edit(
      {
        text,
        facets: [
          facetOn(text, '@davidterterian.bsky.social', {
            $type: 'app.bsky.richtext.facet#mention',
            did: 'did:plc:david',
          }),
          facetOn(text, SHORT_URL, link(FULL_URL)),
        ],
      },
      t => t.replace('now one', 'no one'),
    )
    expect(written.text).toBe(
      `@davidterterian.bsky.social predicted it 5 months ago but no one could unlock it until now:\n\n${SHORT_URL}`,
    )
    expect(targets(written)).toEqual([
      ['@davidterterian.bsky.social', 'did:plc:resolved'],
      [SHORT_URL, FULL_URL],
    ])
  })

  it('keeps links in step with edits before, between and after them', async () => {
    const text = `Nice 🎉 ${SHORT_URL} and ${TIME_TEXT}`
    const written = await edit(
      {
        text,
        facets: [
          facetOn(text, SHORT_URL, link(FULL_URL)),
          facetOn(text, TIME_TEXT, link(TIME_URL)),
        ],
      },
      t => `\n\n👋🏽 ${t}`,
      t => t.replace(' and ', ' and also 🙌 '),
      // An em dash starts with the same UTF-8 byte as the play symbol.
      t => t.replace(TIME_TEXT, `—${TIME_TEXT}`),
      t => `${t} #wow @bob.test https://example.com/a/really/long/path  \n`,
    )
    expect(written.text).toBe(
      `👋🏽 Nice 🎉 ${SHORT_URL} and also 🙌 —${TIME_TEXT} #wow @bob.test example.com/a/really/lon...`,
    )
    expect(targets(written)).toEqual([
      [SHORT_URL, FULL_URL],
      [TIME_TEXT, TIME_URL],
      ['#wow', 'wow'],
      ['@bob.test', 'did:plc:resolved'],
      ['example.com/a/really/lon...', 'https://example.com/a/really/long/path'],
    ])
  })

  it('follows a link the user edits, and drops one they break', async () => {
    const text = `${SHORT_URL} ${TIME_TEXT}`
    const written = await edit(
      {
        text,
        facets: [
          facetOn(text, SHORT_URL, link(FULL_URL)),
          facetOn(text, TIME_TEXT, link(TIME_URL)),
        ],
      },
      t => t.replace('davidterterian.bsky.social', 'someone.else'),
      t => t.replace('0:42', '0:43'),
    )
    expect(written.text).toBe(`secrets.atmo.social/someone.else ▶︎ 0:43`)
    expect(targets(written)).toEqual([
      [
        'secrets.atmo.social/someone.else',
        'https://secrets.atmo.social/someone.else',
      ],
    ])
  })

  it('leaves custom link text that looks like an address as written', async () => {
    const label = 'https://docs.example.com/v1/migration-guide'
    const text = `Read ${label}`
    const written = await edit(
      {text, facets: [facetOn(text, label, link('https://short.link/abc'))]},
      t => t.replace('Read', 'See'),
    )
    expect(written.text).toBe(`See ${label}`)
    expect(targets(written)).toEqual([[label, 'https://short.link/abc']])
  })

  it('follows an edit to a link with an uppercase scheme', async () => {
    const text = 'check example.com/foo'
    const record = {
      text,
      facets: [
        facetOn(text, 'example.com/foo', link('HTTPS://example.com/foo')),
      ],
    }
    const untouched = await edit(record, t => t.replace('check', 'see'))
    expect(targets(untouched)).toEqual([
      ['example.com/foo', 'HTTPS://example.com/foo'],
    ])
    const edited = await edit(record, t => t.replace('/foo', '/bar'))
    expect(edited.text).toBe('check example.com/bar')
    expect(targets(edited)).toEqual([
      ['example.com/bar', 'https://example.com/bar'],
    ])
  })
})
