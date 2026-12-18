import {type StyleProp, StyleSheet, type TextStyle, View} from 'react-native'
import {i18n} from '@lingui/core'
import {fireEvent, render, screen, within} from '@testing-library/react-native'

import {useExternalEmbedsPrefs} from '#/state/preferences'
import {Embed} from '#/components/Post/Embed'
import {ExternalGif} from '#/components/Post/Embed/ExternalEmbed/ExternalGif'
import {ExternalPlayer} from '#/components/Post/Embed/ExternalEmbed/ExternalPlayer'
import {articleFromPost} from '#/features/articles/articles'
import {PublisherCard} from '#/features/publishers/PublisherCard'
import {PUBLISHERS} from '#/features/publishers/publishers'
import {ArticleStory} from './ArticleStory'

jest.mock('#/state/preferences', () => ({
  useExternalEmbedsPrefs: jest.fn(() => undefined),
}))
jest.mock('#/components/Post/Embed', () => ({Embed: jest.fn(() => null)}))
jest.mock('#/lib/hooks/useOpenLink', () => ({useOpenLink: () => jest.fn()}))
jest.mock('#/components/icons/BrandLogo', () => ({BrandLogo: () => null}))
jest.mock('#/features/publishers/PublisherCard', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {
    PublisherCard: jest.fn(() => <View testID="publisherCard" />),
  }
})
jest.mock('#/components/Post/Embed/ExternalEmbed/ExternalPlayer', () => ({
  ExternalPlayer: jest.fn(() => null),
}))
jest.mock('#/components/Post/Embed/ExternalEmbed/ExternalGif', () => ({
  ExternalGif: jest.fn(() => null),
}))
jest.mock('#/components/Post/Embed/ExternalEmbed/Gif', () => ({
  GifEmbed: jest.fn(() => null),
}))

jest.mock('expo-image', () => ({
  Image: (require('react-native') as typeof import('react-native')).View,
}))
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
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/components/icons/Arrow', () => ({
  ArrowTopRight_Stroke2_Corner0_Rounded: () => null,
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

const PUBLISHER = PUBLISHERS[0]

const quotedPost = {
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewNotFound',
    uri: 'at://did:plc:other/app.bsky.feed.post/quoted',
    notFound: true,
  },
} as const

function story({
  text = 'Our reporter spent a week with Cybertruck owners.',
  title = 'Cybertruck loyalists are in mourning',
  description = 'Owners want answers from Elon Musk.',
  uri = 'https://www.example.com/story',
  quote = false,
}: {
  text?: string
  title?: string
  description?: string
  uri?: `${string}:${string}`
  quote?: boolean
} = {}) {
  const link = {
    $type: 'app.bsky.embed.external#view',
    external: {
      uri,
      title,
      description,
      thumb: 'https://example.com/photo.jpg',
    },
  } as const
  return articleFromPost({
    _reactKey: 'one',
    uri: `at://${PUBLISHER.did}/app.bsky.feed.post/one`,
    post: {
      uri: `at://${PUBLISHER.did}/app.bsky.feed.post/one`,
      cid: 'bafytest',
      author: {
        did: PUBLISHER.did,
        handle: 'publisher.example',
        displayName: 'The Publisher',
      },
      record: {},
      indexedAt: '2026-11-12T20:05:00Z',
      embed: quote
        ? {
            $type: 'app.bsky.embed.recordWithMedia#view',
            record: quotedPost,
            media: link,
          }
        : link,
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

function renderStory(article = story(), compact = false, showFollow = true) {
  return render(
    <ArticleStory
      article={article}
      post={article.item.post as Parameters<typeof ArticleStory>[0]['post']}
      showFollow={showFollow}
      actions={<View testID="actionsSlot" />}
      stats={<View testID="statsSlot" />}
      compact={compact}
    />,
  )
}

/** Host-element testIDs in document order, limited to the story's sections. */
function sectionOrder() {
  const sections = new Set([
    'articleStoryHero',
    'storyMedia-wide',
    'storyMedia-column',
    'articleStoryQuote',
    'articleStoryHeadline',
    'actionsSlot',
    'statsSlot',
    'articleStorySummary',
    'articleStoryReadArticle',
    'originalPost',
    'publisherCard',
  ])
  return screen.UNSAFE_root.findAll(
    node =>
      typeof node.type === 'string' && sections.has(node.props.testID ?? ''),
  ).map(node => node.props.testID as string)
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  jest.clearAllMocks()
  jest.mocked(useExternalEmbedsPrefs).mockReturnValue(undefined)
})

it('plays a video link in a wide hero player instead of a still image', () => {
  renderStory(story({uri: 'https://www.youtube.com/watch?v=videoId'}))
  expect(screen.getByTestId('storyMedia-wide')).toBeTruthy()
  expect(ExternalPlayer).toHaveBeenCalled()
  expect(
    screen.queryByTestId('articleStoryHero', {includeHiddenElements: true}),
  ).toBeNull()
})

it('plays an audio link in a column-width player', () => {
  renderStory(story({uri: 'https://open.spotify.com/track/abc123'}))
  expect(screen.getByTestId('storyMedia-column')).toBeTruthy()
  expect(ExternalPlayer).toHaveBeenCalled()
})

it("falls back to the still image when the reader has hidden the player's source", () => {
  jest.mocked(useExternalEmbedsPrefs).mockReturnValue({youtube: 'hide'})
  renderStory(story({uri: 'https://www.youtube.com/watch?v=videoId'}))
  expect(ExternalPlayer).not.toHaveBeenCalled()
  expect(
    screen.getByTestId('articleStoryHero', {includeHiddenElements: true}),
  ).toBeTruthy()
})

it('animates a GIF link as the hero', () => {
  renderStory(story({uri: 'https://giphy.com/gifs/funny-cat-abc123'}))
  expect(screen.getByTestId('storyMedia-column')).toBeTruthy()
  expect(ExternalGif).toHaveBeenCalled()
})

it('in compact form shows only the article card', () => {
  renderStory(story({quote: true}), true)
  expect(sectionOrder()).toEqual([
    'articleStoryHero',
    'articleStoryHeadline',
    'articleStoryReadArticle',
  ])
})

it('reads the article card, then the original post, then the publisher', () => {
  renderStory()
  expect(sectionOrder()).toEqual([
    'articleStoryHero',
    'articleStoryHeadline',
    'articleStorySummary',
    'articleStoryReadArticle',
    'actionsSlot',
    'statsSlot',
    'originalPost',
    'publisherCard',
  ])
})

it('keeps the article in one card: image, source, headline, summary, Read article and actions', () => {
  renderStory()
  const card = screen.getByTestId('articleStoryCard')
  for (const id of [
    'articleStorySource',
    'articleStoryHeadline',
    'articleStorySummary',
    'articleStoryReadArticle',
    'actionsSlot',
    'statsSlot',
  ]) {
    expect(within(card).getByTestId(id)).toBeTruthy()
  }
  expect(
    within(card).getByTestId('articleStoryHero', {includeHiddenElements: true}),
  ).toBeTruthy()
})

it('names the publisher and the article site on the card', () => {
  renderStory()
  const source = screen.getByTestId('articleStorySource')
  expect(within(source).getByText(PUBLISHER.name)).toBeTruthy()
  expect(within(source).getByText('example.com')).toBeTruthy()
})

it("shows the publisher's original post in its own box", () => {
  renderStory()
  const original = screen.getByTestId('originalPost')
  expect(
    within(original).getByText(
      'Our reporter spent a week with Cybertruck owners.',
    ),
  ).toBeTruthy()
})

it('keeps a quoted post inside the original post box', () => {
  renderStory(story({quote: true}))
  const original = screen.getByTestId('originalPost')
  expect(within(original).getByTestId('articleStoryQuote')).toBeTruthy()
  expect(jest.mocked(Embed).mock.calls[0][0].embed).toMatchObject({
    $type: 'app.bsky.embed.record#view',
    record: quotedPost.record,
  })
})

it('shows the publisher card for the post author', () => {
  renderStory()
  expect(jest.mocked(PublisherCard).mock.calls[0][0]).toMatchObject({
    did: PUBLISHER.did,
    framed: true,
    hideFollow: false,
  })
})

it('hides Follow on the publisher card when it should not be offered', () => {
  renderStory(story(), false, false)
  expect(jest.mocked(PublisherCard).mock.calls[0][0]).toMatchObject({
    hideFollow: true,
  })
})

function cardLink() {
  return screen.getByTestId('articleStoryCardLink', {
    includeHiddenElements: true,
  })
}

it('opens the article from anywhere on the card', () => {
  renderStory()
  expect(cardLink().props.to).toBe('https://www.example.com/story')
  expect(screen.queryByTestId('articleStoryHeadlineLink')).toBeNull()
})

it('keeps the card link out of keyboard and screen reader order, since Read article opens the same article', () => {
  renderStory()
  const link = cardLink()
  expect(link.props.tabIndex).toBe(-1)
  expect(link.props['aria-hidden']).toBe(true)
  expect(link.props.importantForAccessibility).toBe('no-hide-descendants')
})

it('underlines the headline and dims the image while the card is hovered', () => {
  renderStory()
  const headlineStyle = (): TextStyle =>
    StyleSheet.flatten(
      screen.getByTestId('articleStoryHeadline').props
        .style as StyleProp<TextStyle>,
    ) ?? {}
  const dim = () =>
    screen.queryByTestId('articleStoryHeroDim', {includeHiddenElements: true})

  expect(headlineStyle().textDecorationLine).not.toBe('underline')
  expect(dim()).toBeNull()

  fireEvent(cardLink(), 'hoverIn')
  expect(headlineStyle().textDecorationLine).toBe('underline')
  expect(dim()).toBeTruthy()

  fireEvent(cardLink(), 'hoverOut')
  expect(headlineStyle().textDecorationLine).not.toBe('underline')
  expect(dim()).toBeNull()
})

it('puts Read article and the actions on one row', () => {
  renderStory()
  const row = screen.getByTestId('articleStoryCta')
  expect(within(row).getByTestId('articleStoryReadArticle')).toBeTruthy()
  expect(within(row).getByTestId('actionsSlot')).toBeTruthy()
})

it('marks the headline as the page heading', () => {
  renderStory()
  const headline = screen.getByTestId('articleStoryHeadline')
  expect(headline.props.accessibilityRole).toBe('header')
  expect(headline.props.children).toBe('Cybertruck loyalists are in mourning')
})

it("uses the publisher's registered name rather than its account display name", () => {
  renderStory()
  expect(screen.queryByText('The Publisher')).toBeNull()
})

it('falls back to the account display name for an unregistered author', () => {
  const article = story()
  const post = {
    ...article.item.post,
    author: {...article.item.post.author, did: 'did:plc:unregistered'},
  } as typeof article.item.post
  renderStory({...article, item: {...article.item, post}})
  const source = screen.getByTestId('articleStorySource')
  expect(within(source).getByText('The Publisher')).toBeTruthy()
})

it('leaves the domain off the card when the link is a generic short link', () => {
  renderStory(story({uri: 'https://buff.ly/4abc'}))
  expect(screen.queryByText('buff.ly')).toBeNull()
})

it('offers a Read article button that opens the article', () => {
  renderStory()
  const button = screen.getByTestId('articleStoryReadArticle')
  expect(button.props.to).toBe('https://www.example.com/story')
  expect(screen.getByText('Read article')).toBeTruthy()
})

it('always shows the original post, even when its text repeats the headline', () => {
  renderStory(story({text: 'Cybertruck loyalists are in mourning'}))
  const original = screen.getByTestId('originalPost')
  expect(
    within(original).getByText('Cybertruck loyalists are in mourning'),
  ).toBeTruthy()
})

it('leaves out the summary when the link has none', () => {
  renderStory(story({description: ''}))
  expect(screen.queryByTestId('articleStorySummary')).toBeNull()
})

it('still shows the original post box when the post has no text', () => {
  renderStory(story({text: ''}))
  expect(screen.getByTestId('originalPost')).toBeTruthy()
})
