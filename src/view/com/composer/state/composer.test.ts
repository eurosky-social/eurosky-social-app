import {type UriString} from '@atproto/syntax'
import {type Facet, RichText, UnicodeString} from '@bsky/sdk/richtext'

import {toShortUrl} from '#/lib/strings/url-helpers'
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
      // As the text inputs do on every change.
      const richtext = new RichText({text: change(post.richtext.text)})
      richtext.detectFacetsWithoutResolution()
      return composerReducer(state, {
        type: 'update_post',
        postId: post.id,
        postAction: {type: 'update_richtext', richtext},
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

    const TIME_URL = 'https://mu.social/profile/did:plc:bob/post/x?t=42'

    /** Opens the editor on a post whose facets are links, given as label and address. */
    function openEdit(postText: string, links: [string, string][]) {
      return createState({
        uri: initEditPost.uri,
        text: postText,
        facets: links.map(([label, uri]) => {
          const byteStart = new UnicodeString(
            postText.slice(0, postText.indexOf(label)),
          ).length
          return {
            index: {
              byteStart,
              byteEnd: byteStart + new UnicodeString(label).length,
            },
            features: [
              {$type: 'app.bsky.richtext.facet#link', uri: uri as UriString},
            ],
          }
        }),
      })
    }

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

    it('keeps a link when typing right before it', () => {
      // The first three start with the same UTF-8 byte as the play symbol.
      for (const typed of ['—', '✨ ', '\u25B6\uFE0E', '🎉']) {
        let state = openEdit(`Nice ${TIME_TEXT}`, [[TIME_TEXT, TIME_URL]])
        state = typeText(state, t => t.replace(TIME_TEXT, typed + TIME_TEXT))
        expect(keptLabels(state)).toEqual([TIME_TEXT])
        state = typeText(state, t => t.replace(typed + TIME_TEXT, TIME_TEXT))
        expect(keptLabels(state)).toEqual([TIME_TEXT])
      }
    })

    it('counts links as the post will show them', () => {
      const long = `https://example.com/${'a'.repeat(100)}`
      // Quoted, so the address written out in full wouldn't detect as a link.
      const quoted = `"${toShortUrl(long)}"`
      const postText = `${quoted} ${'x'.repeat(289 - quoted.length)}`
      let state = openEdit(postText, [[toShortUrl(long), long]])
      expect(state.thread.posts[0].shortenedGraphemeLength).toBe(290)
      state = typeText(state, t => `${t}!`)
      expect(state.thread.posts[0].shortenedGraphemeLength).toBe(291)
    })

    it('counts custom link text that looks like an address as written', () => {
      const label = 'https://docs.example.com/v1/migration-guide'
      const postText = `Read ${label}`
      let state = openEdit(postText, [[label, 'https://short.link/abc']])
      state = typeText(state, t => t.replace('Read', 'See'))
      expect(state.thread.posts[0].shortenedGraphemeLength).toBe(
        `See ${label}`.length,
      )
    })

    it('brings a dropped link back on undo', () => {
      let state = openEdit(`Nice ${TIME_TEXT}`, [[TIME_TEXT, TIME_URL]])
      const opened = state.thread.posts[0].richtext.text
      state = typeText(state, t => t.replace('0:42', '0:4'))
      state = typeText(state, t => `Very ${t}`)
      expect(keptLabels(state)).toEqual([])
      state = typeText(state, t => t.replace('Very ', ''))
      state = typeText(state, () => opened)
      expect(keptLabels(state)).toEqual([TIME_TEXT])
    })

    it('opens CRLF text the way the web editor reads it', () => {
      let state = openEdit(`Line 1\r\n${TIME_TEXT} hello\rbye`, [
        [TIME_TEXT, TIME_URL],
      ])
      expect(state.thread.posts[0].richtext.text).toBe(
        `Line 1\n${TIME_TEXT} hello\nbye`,
      )
      expect(keptLabels(state)).toEqual([TIME_TEXT])
      // The web editor turns "\r\n" into "\n" on its first update.
      state = typeText(state, t => `${t.replace(/\r\n?/g, '\n')}!`)
      expect(keptLabels(state)).toEqual([TIME_TEXT])
    })

    it('leaves a link with an uppercase scheme as the post shows it', () => {
      const state = openEdit('check example.com/foo', [
        ['example.com/foo', 'HTTPS://example.com/foo'],
      ])
      expect(state.thread.posts[0].richtext.text).toBe('check example.com/foo')
      expect(keptLabels(state)).toEqual(['example.com/foo'])
    })
  })
})

describe('createComposerState', () => {
  const quoteUri = 'at://did:plc:alice/app.bsky.feed.post/3kquote'

  it('quotes the post at initQuoteUri', () => {
    const state = createComposerState({
      initText: undefined,
      initMention: undefined,
      initImageUris: undefined,
      initQuoteUri: quoteUri,
      initInteractionSettings: undefined,
      initExternalUri: undefined,
      initEditPost: undefined,
    })

    expect(state.thread.posts[0].embed.quote).toEqual({
      type: 'link',
      uri: 'https://bsky.app/profile/did:plc:alice/post/3kquote',
    })
  })

  it('prefers initQuoteUri over a post link in initText', () => {
    const state = createComposerState({
      initText: 'look https://bsky.app/profile/bob.test/post/3kother',
      initMention: undefined,
      initImageUris: undefined,
      initQuoteUri: quoteUri,
      initInteractionSettings: undefined,
      initExternalUri: undefined,
      initEditPost: undefined,
    })

    expect(state.thread.posts[0].embed.quote?.uri).toBe(
      'https://bsky.app/profile/did:plc:alice/post/3kquote',
    )
  })
})

describe('the topic of a thread (EUROSKY)', () => {
  function writeFirstPost(
    state: ReturnType<typeof createState>,
    text: string,
    index = 0,
  ) {
    const richtext = new RichText({text})
    richtext.detectFacetsWithoutResolution()
    return composerReducer(state, {
      type: 'update_post',
      postId: state.thread.posts[index].id,
      postAction: {type: 'update_richtext', richtext},
    })
  }

  it('starts empty, ready to take the first hashtag', () => {
    expect(createState().topic).toEqual({value: '', followsHashtag: true})
  })

  it('takes the first hashtag of the first post, which stays in the text', () => {
    const state = writeFirstPost(createState(), 'Dawn #PhotoOfTheDay #Spree')
    expect(state.topic).toEqual({
      value: 'PhotoOfTheDay',
      followsHashtag: true,
    })
    expect(state.thread.posts[0].richtext.text).toBe(
      'Dawn #PhotoOfTheDay #Spree',
    )
  })

  it("ignores the hashtags of the thread's other posts", () => {
    let state = writeFirstPost(createState(), 'Dawn')
    state = composerReducer(state, {type: 'add_post'})
    state = writeFirstPost(state, 'More #Berlin', 1)
    expect(state.topic?.value).toBe('')
  })

  it('keeps a topic the writer typed', () => {
    let state = composerReducer(createState(), {
      type: 'set_topic',
      value: 'Formula 1',
    })
    state = writeFirstPost(state, 'Lap 12 #Monza')
    expect(state.topic).toEqual({value: 'Formula 1', followsHashtag: false})
    expect(state.isDirty).toBe(true)
  })

  it('stays empty after the writer cleared it by hand', () => {
    let state = writeFirstPost(createState(), 'Dawn #PhotoOfTheDay')
    state = composerReducer(state, {type: 'set_topic', value: ''})
    state = writeFirstPost(state, 'Dawn #PhotoOfTheDay #Berlin')
    expect(state.topic).toEqual({value: '', followsHashtag: false})
  })

  it('takes the spelling the topics service knows for the hashtag', () => {
    let state = writeFirstPost(createState(), 'Dawn #PhotoOfTheDay')
    state = composerReducer(state, {
      type: 'apply_known_topic',
      displayName: 'Photo of the Day',
    })
    expect(state.topic?.value).toBe('Photo of the Day')
    // An answer for another topic changes nothing.
    expect(
      composerReducer(state, {type: 'apply_known_topic', displayName: 'Photo'}),
    ).toBe(state)
  })

  it("starts with the topic of the feed it was started from, as the writer's", () => {
    let state = composerReducer(createState(), {
      type: 'apply_feed_topic',
      displayName: 'Formula 1',
    })
    expect(state.topic).toEqual({value: 'Formula 1', followsHashtag: false})
    // Nothing the writer did: closing asks nothing.
    expect(state.isDirty).toBe(false)
    // Hashtags typed afterwards don't change it.
    state = writeFirstPost(state, 'Lap 12 #Monza')
    expect(state.topic?.value).toBe('Formula 1')
    // An answer arriving after the first hashtag filled the topic still wins.
    let hashtagFirst = writeFirstPost(createState(), 'Lap 12 #Monza')
    hashtagFirst = composerReducer(hashtagFirst, {
      type: 'apply_feed_topic',
      displayName: 'Formula 1',
    })
    expect(hashtagFirst.topic?.value).toBe('Formula 1')
  })

  it("starts with the topic of the topic page it was started from, as the writer's", () => {
    const fromTopicPage = (initText?: string) =>
      createComposerState({
        initText,
        initMention: undefined,
        initImageUris: undefined,
        initQuoteUri: undefined,
        initInteractionSettings: undefined,
        initExternalUri: undefined,
        initEditPost: undefined,
        initTopic: ' #Formula  1 ',
      })
    let state = fromTopicPage()
    expect(state.topic).toEqual({value: 'Formula 1', followsHashtag: false})
    expect(state.isDirty).toBe(false)
    // Hashtags, typed or shared, don't change it.
    state = writeFirstPost(state, 'Lap 12 #Monza')
    expect(state.topic?.value).toBe('Formula 1')
    expect(fromTopicPage('Read this #Monza').topic?.value).toBe('Formula 1')
    // The writer can still change or clear it.
    state = composerReducer(state, {type: 'set_topic', value: ''})
    expect(state.topic).toEqual({value: '', followsHashtag: false})
  })

  it("keeps a topic the writer chose before the feed's topic was named", () => {
    const state = composerReducer(createState(), {
      type: 'set_topic',
      value: 'Night Trains',
    })
    expect(
      composerReducer(state, {
        type: 'apply_feed_topic',
        displayName: 'Formula 1',
      }),
    ).toBe(state)
  })

  it('follows the new first post when the first one is removed', () => {
    let state = writeFirstPost(createState(), 'Dawn #PhotoOfTheDay')
    state = composerReducer(state, {type: 'add_post'})
    state = writeFirstPost(state, 'Later #Berlin', 1)
    state = composerReducer(state, {
      type: 'remove_post',
      postId: state.thread.posts[0].id,
    })
    expect(state.topic?.value).toBe('Berlin')
  })

  it('takes the first hashtag of shared text', () => {
    const state = createComposerState({
      initText: 'Read this #ClimateWeek',
      initMention: undefined,
      initImageUris: undefined,
      initQuoteUri: undefined,
      initInteractionSettings: undefined,
      initExternalUri: undefined,
      initEditPost: undefined,
    })
    expect(state.topic?.value).toBe('ClimateWeek')
  })

  it('has none while editing a post: an edit saves only the text', () => {
    const state = createState({
      uri: 'at://did:plc:alice/app.bsky.feed.post/3mqzrvi4gh22n',
      text: 'Dawn #PhotoOfTheDay',
      facets: [],
    })
    expect(state.topic).toBeUndefined()
    expect(composerReducer(state, {type: 'set_topic', value: 'Photo'})).toBe(
      state,
    )
  })

  it('takes the first hashtag again for a restored draft', () => {
    const richtext = new RichText({text: 'Dawn #PhotoOfTheDay'})
    richtext.detectFacetsWithoutResolution()
    const state = composerReducer(
      composerReducer(createState(), {type: 'set_topic', value: 'Typed'}),
      {
        type: 'restore_from_draft',
        draftId: 'draft-1',
        posts: [
          {
            id: 'p1',
            richtext,
            labels: [],
            embed: {quote: undefined, media: undefined, link: undefined},
            shortenedGraphemeLength: richtext.graphemeLength,
          },
        ],
        threadgateAllow: undefined,
        postgateEmbeddingRules: undefined,
        loadedMedia: new Map(),
        originalLocalRefs: new Set(),
      },
    )
    expect(state.topic).toEqual({
      value: 'PhotoOfTheDay',
      followsHashtag: true,
    })
  })
})
