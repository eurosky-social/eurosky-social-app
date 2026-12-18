import {articleFromPost} from '#/features/articles/articles'
import {publisherStoryKind} from './storyKind'

/* Card registries load native UI; only their matching matters here. */
jest.mock('#/components/icons/brands/Attie', () => ({
  Attie_Filled_Corner0_Rounded: () => null,
}))
jest.mock('#/features/customEmbeds/registry', () => ({
  matchCustomEmbed: ({uri}: {uri: string}) =>
    uri.startsWith('https://custom.example/') ? {} : null,
}))

type Embed = Parameters<typeof articleFromPost>[0]['post']['embed']

const link = {
  $type: 'app.bsky.embed.external#view',
  external: {
    uri: 'https://example.com/story',
    title: 'A real headline',
    description: 'A real summary',
    thumb: 'https://example.com/photo.jpg',
  },
} as const

const quotedPost = {
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewNotFound',
    uri: 'at://did:plc:other/app.bsky.feed.post/quoted',
    notFound: true,
  },
} as const

const images = {
  $type: 'app.bsky.embed.images#view' as const,
  images: [
    {
      thumb: 'https://example.com/thumb.jpg' as const,
      fullsize: 'https://example.com/full.jpg' as const,
      alt: '',
    },
  ],
}

function video(presentation?: 'gif' | 'default') {
  return {
    $type: 'app.bsky.embed.video#view',
    cid: 'bafyvideo',
    playlist: 'https://example.com/video.m3u8',
    presentation,
  } as const
}

function article(embed?: Embed, text = 'Publisher caption') {
  return articleFromPost({
    _reactKey: 'one',
    uri: 'at://did:plc:test/app.bsky.feed.post/one',
    post: {
      uri: 'at://did:plc:test/app.bsky.feed.post/one',
      cid: 'bafytest',
      author: {did: 'did:plc:test', handle: 'test.example'},
      record: {},
      indexedAt: '2026-10-28T12:00:00Z',
      embed,
    },
    record: {
      $type: 'app.bsky.feed.post',
      text,
      createdAt: '2026-10-28T12:00:00Z',
    },
    moderation: {
      ui: () => ({}),
    } as unknown as Parameters<typeof articleFromPost>[0]['moderation'],
  })
}

describe('article layout, led by the linked story', () => {
  it('takes a link with a real title', () => {
    expect(publisherStoryKind(article(link))).toBe('article')
  })

  it('takes a titled link without a preview image', () => {
    expect(
      publisherStoryKind(
        article({...link, external: {...link.external, thumb: undefined}}),
      ),
    ).toBe('article')
  })

  it('takes a titled video link, which plays as its hero', () => {
    expect(
      publisherStoryKind(
        article({
          ...link,
          external: {
            ...link.external,
            uri: 'https://www.youtube.com/watch?v=videoId',
          },
        }),
      ),
    ).toBe('article')
  })

  it('takes a titled link that also quotes a post', () => {
    expect(
      publisherStoryKind(
        article({
          $type: 'app.bsky.embed.recordWithMedia#view',
          record: quotedPost,
          media: link,
        }),
      ),
    ).toBe('article')
  })
})

describe('post layout, led by the post itself', () => {
  it('takes text-only posts', () => {
    expect(publisherStoryKind(article(undefined))).toBe('post')
  })

  it('takes image posts', () => {
    expect(publisherStoryKind(article(images))).toBe('post')
  })

  it('takes GIF-style video uploads', () => {
    expect(publisherStoryKind(article(video('gif')))).toBe('post')
  })

  it('takes quote posts', () => {
    expect(publisherStoryKind(article(quotedPost))).toBe('post')
  })

  it.each(['', '   '])('takes links whose title is %j', title => {
    expect(
      publisherStoryKind(
        article({...link, external: {...link.external, title}}),
      ),
    ).toBe('post')
  })

  it('takes rich link cards, which keep their own card design', () => {
    expect(
      publisherStoryKind(
        article({
          ...link,
          external: {
            ...link.external,
            associatedRefs: [
              {
                uri: 'at://did:plc:site/site.standard.document/abc',
                cid: 'bafydoc',
              },
            ],
          },
        }),
      ),
    ).toBe('post')
  })

  it('takes custom embed links, which keep their own card design', () => {
    expect(
      publisherStoryKind(
        article({
          ...link,
          external: {...link.external, uri: 'https://custom.example/event'},
        }),
      ),
    ).toBe('post')
  })
})

it('leaves video posts to their existing layout until they hand off to Shorts', () => {
  expect(publisherStoryKind(article(video()))).toBeUndefined()
})
