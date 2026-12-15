import {type LinkResolvers} from '#/lib/api/resolve'
import {
  composerReducer,
  createComposerState,
} from '#/view/com/composer/state/composer'
import {app} from '#/lexicons'
import {composerStateToDraft, draftToComposerPosts} from './api'

jest.mock('#/lib/api/resolve', () => ({resolveLink: jest.fn()}))
jest.mock('#/lib/deviceName', () => ({getDeviceName: () => 'Test device'}))
jest.mock('#/lib/media/manip', () => ({getImageDim: jest.fn()}))
jest.mock('#/lib/media/video/util', () => ({mimeToExt: jest.fn()}))
jest.mock('#/analytics/identifiers', () => ({getDeviceId: () => 'test-device'}))
jest.mock('#/state/gallery', () => ({createInitialImages: jest.fn()}))
jest.mock('#/state/queries/threadgate/util', () => ({
  threadgateAllowUISettingToAllowRecordValue: () => [],
}))
jest.mock('#/state/queries/threadgate', () => ({
  threadgateRecordToAllowUISetting: () => [],
}))
jest.mock('#/state/queries/postgate/util', () => ({
  createPostgateRecord: () => ({}),
}))
jest.mock('./logger', () => ({logger: {debug: jest.fn()}}))
jest.mock('./storage', () => ({}))
let mockTilesAvailable = false
jest.mock('#/features/tiles/availability', () => ({
  get TILES_AVAILABLE() {
    return mockTilesAvailable
  },
}))

it('restores legacy seasonal drafts as ordinary posts without losing their text', async () => {
  let state = createComposerState({
    initText: 'Trick or treat',
    initExternalUri: undefined,
    initEditPost: undefined,
    initMention: undefined,
    initImageUris: undefined,
    initQuoteUri: undefined,
    initInteractionSettings: undefined,
  })
  state = composerReducer(state, {type: 'add_post'})
  const {draft} = await composerStateToDraft({} as LinkResolvers, state)
  const legacy = {
    ...draft,
    posts: draft.posts.map((post, index) =>
      index === 0 ? {...post, halloweenCostumeNumber: 3} : post,
    ),
  }
  const parsed = app.bsky.draft.defs.draft.parse(legacy)
  const {posts} = await draftToComposerPosts(parsed, new Map())
  expect(posts).toHaveLength(2)
  expect(posts[0].richtext.text).toBe('Trick or treat')
  expect(posts[0]).not.toHaveProperty('halloweenCostumeNumber')
  expect(posts[1]).not.toHaveProperty('halloweenCostumeNumber')
})

describe('restoring a draft with a tile', () => {
  const TILE = 'at://did:plc:author/ing.dasl.masl/minesweeper'

  function draftWithLink(uri: string) {
    return app.bsky.draft.defs.draft.parse({
      $type: 'app.bsky.draft.defs#draft',
      posts: [
        {
          $type: 'app.bsky.draft.defs#draftPost',
          text: 'Play this',
          embedExternals: [
            {$type: 'app.bsky.draft.defs#draftEmbedExternal', uri},
          ],
        },
      ],
    })
  }

  afterEach(() => {
    mockTilesAvailable = false
  })

  it('leaves the tile out where tiles are off, and keeps the text', async () => {
    const {posts} = await draftToComposerPosts(draftWithLink(TILE), new Map())
    expect(posts[0].richtext.text).toBe('Play this')
    expect(posts[0].embed.link).toBeUndefined()
  })

  it('keeps the tile where tiles are on, as on the web', async () => {
    mockTilesAvailable = true
    const {posts} = await draftToComposerPosts(draftWithLink(TILE), new Map())
    expect(posts[0].embed.link).toEqual({type: 'link', uri: TILE})
  })

  it('still restores an ordinary link where tiles are off', async () => {
    const {posts} = await draftToComposerPosts(
      draftWithLink('https://example.com/'),
      new Map(),
    )
    expect(posts[0].embed.link).toEqual({
      type: 'link',
      uri: 'https://example.com/',
    })
  })
})
