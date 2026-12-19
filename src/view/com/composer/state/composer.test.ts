import {RichText} from '@bsky/sdk/richtext'

import {composerReducer, createComposerState, type PostAction} from './composer'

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

function createState() {
  return createComposerState({
    initText: undefined,
    initExternalUri: undefined,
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

  describe('poll', () => {
    function updatePost(
      state: ReturnType<typeof createState>,
      postAction: PostAction,
    ) {
      return composerReducer(state, {
        type: 'update_post',
        postId: state.thread.posts[0].id,
        postAction,
      })
    }

    it('ignores embeds added while a poll is attached', () => {
      let state = updatePost(createState(), {type: 'poll_add'})
      state = updatePost(state, {
        type: 'embed_add_uri',
        uri: 'https://example.com',
      })

      expect(state.thread.posts[0].poll).toBeDefined()
      expect(state.thread.posts[0].embed.link).toBeUndefined()
    })

    it('does not add a poll to a post with an embed', () => {
      let state = updatePost(createState(), {
        type: 'embed_add_uri',
        uri: 'https://example.com',
      })
      state = updatePost(state, {type: 'poll_add'})

      expect(state.thread.posts[0].poll).toBeUndefined()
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
    })
    expect(state.topic?.value).toBe('ClimateWeek')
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
