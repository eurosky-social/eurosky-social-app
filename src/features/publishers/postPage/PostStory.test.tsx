import {View} from 'react-native'
import {i18n} from '@lingui/core'
import {render, screen, within} from '@testing-library/react-native'

import {Embed} from '#/components/Post/Embed'
import {ImageEmbed} from '#/components/Post/Embed/ImageEmbed'
import {VideoEmbed} from '#/components/Post/Embed/VideoEmbed'
import {articleFromPost} from '#/features/articles/articles'
import {PUBLISHERS} from '#/features/publishers/publishers'
import {PostStory} from './PostStory'

jest.mock('@lingui/react', () => ({
  useLingui: () => ({
    _: ({message}: {message: string}) => message,
    i18n: {date: () => 'Nov 12'},
  }),
  Trans: ({message}: {message: string}) => message,
}))
jest.mock('#/lib/strings/time', () => ({
  niceDate: () => '20:05 · 12 Nov 2026',
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  web: (style: unknown) => style,
  useBreakpoints: () => ({gtMobile: true}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: new Proxy({}, {get: () => '#000'}),
  }),
}))
jest.mock('#/components/Link', () => {
  const {createElement} = require('react') as typeof import('react')
  const {View, Text} = require('react-native') as typeof import('react-native')
  return {
    Link: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(View, props, children),
    InlineLinkText: Text,
  }
})
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/components/ProfileBadges', () => ({ProfileBadges: () => null}))
jest.mock('#/components/Post/Translated', () => ({TranslatedPost: () => null}))
jest.mock('#/components/PostEditedIndicator', () => ({
  PostEditedIndicator: () => null,
}))
jest.mock('#/view/com/util/UserAvatar', () => ({
  PreviewableUserAvatar: () => null,
}))
jest.mock('#/state/cache/profile-shadow', () => ({
  useProfileShadow: (profile: unknown) => profile,
}))
jest.mock('#/components/RichText', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Text} = require('react-native') as typeof import('react-native')
  return {
    RichText: ({value, ...props}: {value: {text: string}}) =>
      createElement(Text, props, value.text),
  }
})
jest.mock('#/lib/hooks/useOpenLink', () => ({useOpenLink: () => jest.fn()}))
jest.mock('#/components/icons/BrandLogo', () => ({BrandLogo: () => null}))
jest.mock('#/components/Button', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Pressable, Text} =
    require('react-native') as typeof import('react-native')
  return {
    Button: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(Pressable, props, children),
    ButtonText: Text,
    ButtonIcon: () => null,
  }
})
jest.mock('#/features/publishers/PublisherCard', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {PublisherCard: () => <View testID="publisherCard" />}
})
jest.mock('#/components/Post/Embed', () => ({
  Embed: jest.fn(() => null),
}))
jest.mock('#/components/Post/Embed/ImageEmbed', () => ({
  ImageEmbed: jest.fn(() => null),
}))
jest.mock('#/components/Post/Embed/VideoEmbed', () => ({
  VideoEmbed: jest.fn(() => null),
}))

type Embed = Parameters<typeof articleFromPost>[0]['post']['embed']

const PUBLISHER = PUBLISHERS[0]

function image(width: number, height: number) {
  return {
    thumb: 'https://example.com/thumb.jpg' as const,
    fullsize: 'https://example.com/full.jpg' as const,
    alt: 'A photo',
    aspectRatio: {width, height},
  }
}

const quotedPost = {
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewNotFound',
    uri: 'at://did:plc:other/app.bsky.feed.post/quoted',
    notFound: true,
  },
} as const

function story(
  embed?: Embed,
  text = 'Photos: The storm hits the coast\nCrews are clearing roads tonight.',
) {
  return articleFromPost({
    _reactKey: 'one',
    uri: `at://${PUBLISHER.did}/app.bsky.feed.post/one`,
    post: {
      uri: `at://${PUBLISHER.did}/app.bsky.feed.post/one`,
      cid: 'bafytest',
      author: {did: PUBLISHER.did, handle: 'publisher.example'},
      record: {},
      indexedAt: '2026-11-12T20:05:00Z',
      embed,
    },
    record: {
      $type: 'app.bsky.feed.post',
      text,
      createdAt: '2026-11-12T20:05:00Z',
    },
    moderation: {
      ui: () => ({}),
    } as unknown as Parameters<typeof articleFromPost>[0]['moderation'],
  })
}

function renderStory(article = story(), compact = false) {
  return render(
    <PostStory
      article={article}
      post={article.item.post as Parameters<typeof PostStory>[0]['post']}
      actions={<View testID="actionsSlot" />}
      stats={<View testID="statsSlot" />}
      compact={compact}
    />,
  )
}

/** Host-element testIDs in document order, limited to the story's sections. */
function sectionOrder() {
  const sections = new Set([
    'storyMedia-wide',
    'storyMedia-column',
    'postStoryHeadline',
    'articleStorySource',
    'originalPost',
    'publisherCard',
    'actionsSlot',
    'statsSlot',
    'postStoryBody',
    'postStoryEmbed',
  ])
  return screen.UNSAFE_root.findAll(
    node =>
      typeof node.type === 'string' && sections.has(node.props.testID ?? ''),
  ).map(node => node.props.testID as string)
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  jest.clearAllMocks()
})

it('reads media, headline, the rest of the text, actions, stats, then the original post and publisher', () => {
  renderStory(
    story({$type: 'app.bsky.embed.images#view', images: [image(1600, 900)]}),
  )
  expect(sectionOrder()).toEqual([
    'storyMedia-wide',
    'postStoryHeadline',
    'postStoryBody',
    'actionsSlot',
    'statsSlot',
    'originalPost',
    'publisherCard',
  ])
})

it('uses the first line as the page heading and the rest as the body', () => {
  renderStory(story(undefined))
  const headline = screen.getByTestId('postStoryHeadline')
  expect(headline.props.accessibilityRole).toBe('header')
  expect(screen.getByText('Photos: The storm hits the coast')).toBeTruthy()
  expect(screen.getByText('Crews are clearing roads tonight.')).toBeTruthy()
})

it('leaves out the body when the post is a single line', () => {
  renderStory(story(undefined, 'The storm hits the coast'))
  expect(screen.queryByTestId('postStoryBody')).toBeNull()
})

it('gives a wide single image the wide hero', () => {
  renderStory(
    story({$type: 'app.bsky.embed.images#view', images: [image(1600, 900)]}),
  )
  expect(screen.getByTestId('storyMedia-wide')).toBeTruthy()
})

it('keeps a tall single image in the reading column', () => {
  renderStory(
    story({$type: 'app.bsky.embed.images#view', images: [image(900, 1600)]}),
  )
  expect(screen.getByTestId('storyMedia-column')).toBeTruthy()
})

it('shows several images as a wide swipeable carousel', () => {
  renderStory(
    story({
      $type: 'app.bsky.embed.images#view',
      images: [image(1600, 900), image(900, 1600)],
    }),
  )
  expect(screen.getByTestId('storyMedia-wide')).toBeTruthy()
  expect(jest.mocked(ImageEmbed).mock.calls[0][0]).toMatchObject({
    imageLayout: 'carousel',
  })
})

it('plays a GIF-style video upload in the reading column', () => {
  renderStory(
    story({
      $type: 'app.bsky.embed.video#view',
      cid: 'bafyvideo',
      playlist: 'https://example.com/video.m3u8',
      presentation: 'gif',
    }),
  )
  expect(screen.getByTestId('storyMedia-column')).toBeTruthy()
  expect(VideoEmbed).toHaveBeenCalled()
})

it('has no media for a text-only post', () => {
  renderStory(story(undefined))
  expect(screen.queryByTestId('storyMedia-wide')).toBeNull()
  expect(screen.queryByTestId('storyMedia-column')).toBeNull()
})

it('shows a quoted post inside the original post box', () => {
  renderStory(story(quotedPost))
  const original = screen.getByTestId('originalPost')
  expect(within(original).getByTestId('postStoryEmbed')).toBeTruthy()
  expect(jest.mocked(Embed).mock.calls[0][0].embed).toBe(quotedPost)
})

it('shows the quoted post separately from images posted alongside it', () => {
  const images = {
    $type: 'app.bsky.embed.images#view' as const,
    images: [image(1600, 900)],
  }
  renderStory(
    story({
      $type: 'app.bsky.embed.recordWithMedia#view',
      record: quotedPost,
      media: images,
    }),
  )
  expect(screen.getByTestId('storyMedia-wide')).toBeTruthy()
  expect(jest.mocked(Embed).mock.calls[0][0].embed).toMatchObject({
    $type: 'app.bsky.embed.record#view',
    record: quotedPost.record,
  })
})

it('keeps an untitled link in its normal link card', () => {
  const link = {
    $type: 'app.bsky.embed.external#view',
    external: {uri: 'https://example.com/story', title: '', description: ''},
  } as const
  renderStory(story(link))
  expect(jest.mocked(Embed).mock.calls[0][0].embed).toBe(link)
})

it('in compact form shows only media, headline and source', () => {
  renderStory(
    story({
      $type: 'app.bsky.embed.recordWithMedia#view',
      record: quotedPost,
      media: {$type: 'app.bsky.embed.images#view', images: [image(1600, 900)]},
    }),
    true,
  )
  expect(sectionOrder()).toEqual([
    'storyMedia-column',
    'postStoryHeadline',
    'articleStorySource',
  ])
})
