import {type UriString} from '@atproto/syntax'
import {type Facet, RichText, UnicodeString} from '@bsky/sdk/richtext'

import {type ComposerImage} from '#/state/gallery'
import {type ComposerOptsEditPost} from '#/state/shell/composer'
import {composerReducer, createComposerState} from './composer'

jest.mock('#/state/gallery', () => ({
  createInitialImages: jest.fn(),
}))
jest.mock('#/logger', () => ({
  logger: {
    warn: jest.fn(),
  },
}))
jest.mock('#/state/queries/postgate/util', () => ({
  createPostgateRecord: jest.fn(() => ({})),
}))
jest.mock('#/state/queries/threadgate', () => ({
  threadgateRecordToAllowUISetting: jest.fn(() => []),
}))

function createState(initEditPost?: ComposerOptsEditPost) {
  return createComposerState({
    initText: undefined,
    initExternalUri: undefined,
    initEditPost,
    initMention: undefined,
    initImageUris: undefined,
    initQuoteUri: undefined,
    initInteractionSettings: undefined,
  })
}

describe('composerReducer', () => {
  describe('add_post', () => {
    it('selects the appended post and requests focus', () => {
      const state = createState()

      const nextState = composerReducer(state, {type: 'add_post'})

      expect(nextState.thread.posts).toHaveLength(2)
      expect(nextState.activePostIndex).toBe(1)
      expect(nextState.mutableNeedsFocusActive).toBe(true)
    })

    it('selects a post inserted in the middle of a thread', () => {
      let state = createState()
      state = composerReducer(state, {type: 'add_post'})
      state = composerReducer(state, {type: 'add_post'})

      const lastPostId = state.thread.posts[2].id
      state = composerReducer(state, {
        type: 'focus_post',
        postId: state.thread.posts[0].id,
      })

      const nextState = composerReducer(state, {type: 'add_post'})

      expect(nextState.thread.posts).toHaveLength(4)
      expect(nextState.activePostIndex).toBe(1)
      expect(nextState.thread.posts[2].id).not.toBe(lastPostId)
      expect(nextState.thread.posts[3].id).toBe(lastPostId)
      expect(nextState.mutableNeedsFocusActive).toBe(true)
    })
  })

  describe('editing a post', () => {
    const FULL_URL = 'https://secrets.atmo.social/davidterterian.bsky.social'
    const SHORT_URL = 'secrets.atmo.social/davidterteri...'
    const TIME_TEXT = '\u25B6\uFE0E 0:42'
    const text = `${SHORT_URL} 🎉 ${TIME_TEXT}`

    function linkOn(label: string, uri: string): Facet {
      const byteStart = new UnicodeString(text.slice(0, text.indexOf(label)))
        .length
      return {
        index: {
          byteStart,
          byteEnd: byteStart + new UnicodeString(label).length,
        },
        features: [
          {$type: 'app.bsky.richtext.facet#link', uri: uri as UriString},
        ],
      }
    }

    function typeText(
      state: ReturnType<typeof createState>,
      change: (text: string) => string,
    ) {
      const post = state.thread.posts[0]
      return composerReducer(state, {
        type: 'update_post',
        postId: post.id,
        postAction: {
          type: 'update_richtext',
          richtext: new RichText({text: change(post.richtext.text)}),
        },
      })
    }

    function keptLabels(state: ReturnType<typeof createState>) {
      const unicode = new UnicodeString(state.thread.posts[0].richtext.text)
      return state.editPost!.keptFacets.map(f =>
        unicode.slice(f.index.byteStart, f.index.byteEnd),
      )
    }

    const initEditPost = {
      uri: 'at://did:plc:alice/app.bsky.feed.post/3mqzrvi4gh22n',
      text,
      facets: [
        linkOn(SHORT_URL, FULL_URL),
        linkOn(TIME_TEXT, 'https://mu.social/profile/did:plc:bob/post/x?t=42'),
      ],
    }

    it('opens with shortened links written out in full', () => {
      const state = createState(initEditPost)
      const opened = `${FULL_URL} 🎉 ${TIME_TEXT}`
      expect(state.thread.posts[0].richtext.text).toBe(opened)
      expect(state.editPost?.initialText).toBe(opened)
      expect(keptLabels(state)).toEqual([TIME_TEXT])
    })

    it('keeps the other links in step with the text', () => {
      let state = createState(initEditPost)
      state = typeText(state, t => `👋🏽 ${t}`)
      expect(keptLabels(state)).toEqual([TIME_TEXT])
      state = typeText(state, t => t.replace('0:42', '0:4'))
      expect(keptLabels(state)).toEqual([])
    })

    it('does not track links when creating a post', () => {
      expect(createState().editPost).toBeUndefined()
    })

    it('ignores embeds, which an edit does not save', () => {
      let state = createState(initEditPost)
      const postId = state.thread.posts[0].id
      state = composerReducer(state, {
        type: 'update_post',
        postId,
        postAction: {type: 'embed_add_uri', uri: FULL_URL},
      })
      state = composerReducer(state, {
        type: 'update_post',
        postId,
        postAction: {
          type: 'embed_add_uri',
          uri: 'https://bsky.app/profile/bob.test/post/3abc',
        },
      })
      state = composerReducer(state, {
        type: 'update_post',
        postId,
        postAction: {type: 'embed_add_images', images: [{} as ComposerImage]},
      })
      expect(state.thread.posts[0].embed).toEqual({
        quote: undefined,
        media: undefined,
        link: undefined,
      })
    })
  })
})
