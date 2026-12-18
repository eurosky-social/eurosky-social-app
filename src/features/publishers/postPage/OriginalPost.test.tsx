import {Text} from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render, screen, within} from '@testing-library/react-native'

import {articleFromPost} from '#/features/articles/articles'
import {OriginalPost} from './OriginalPost'

const mockOpenLink = jest.fn()
jest.mock('#/lib/hooks/useOpenLink', () => ({
  useOpenLink: () => mockOpenLink,
}))
jest.mock('#/components/icons/BrandLogo', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {BrandLogo: () => <View testID="brandLogo" />}
})
jest.mock('#/components/Button', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Pressable, Text} =
    require('react-native') as typeof import('react-native')
  return {
    Button: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(Pressable, props, children),
    ButtonText: Text,
  }
})
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  web: (style: unknown) => style,
  useTheme: () => ({atoms: new Proxy({}, {get: () => ({})})}),
}))
jest.mock('#/components/Link', () => {
  const {createElement} = require('react') as typeof import('react')
  const {View, Text} = require('react-native') as typeof import('react-native')
  return {
    Link: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(View, props, children),
    InlineLinkText: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(Text, props, children),
  }
})
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/components/Post/Translated', () => ({TranslatedPost: () => null}))
jest.mock('#/components/PostEditedIndicator', () => ({
  PostEditedIndicator: () => null,
}))
jest.mock('#/components/RichText', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Text} = require('react-native') as typeof import('react-native')
  return {
    RichText: ({value, ...props}: {value: {text: string}}) =>
      createElement(Text, props, value.text),
  }
})

function article(text = 'Les meubles totems du designer Martin Szekely') {
  return articleFromPost({
    _reactKey: 'one',
    uri: 'at://did:plc:lemonde/app.bsky.feed.post/3abc',
    post: {
      uri: 'at://did:plc:lemonde/app.bsky.feed.post/3abc',
      cid: 'bafytest',
      author: {did: 'did:plc:lemonde', handle: 'lemonde.fr'},
      record: {},
      indexedAt: '2026-11-13T13:22:00Z',
    },
    record: {
      $type: 'app.bsky.feed.post',
      text,
      createdAt: '2026-11-13T13:22:00Z',
    },
    moderation: {
      ui: () => ({}),
    } as unknown as Parameters<typeof articleFromPost>[0]['moderation'],
  })
}

function renderPost(
  props: Partial<React.ComponentProps<typeof OriginalPost>> = {},
) {
  const story = article()
  return render(
    <I18nProvider i18n={i18n}>
      <OriginalPost
        article={story}
        post={
          story.item.post as React.ComponentProps<typeof OriginalPost>['post']
        }
        {...props}
      />
    </I18nProvider>,
  )
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

it('opens with a heading saying where it was posted', () => {
  renderPost()
  expect(screen.getByTestId('originalPostHeading')).toHaveTextContent(
    'Posted to Mu Social',
  )
})

it('shows when it was posted beside the heading, linked to the post on Mu Social', () => {
  renderPost()
  const header = screen.getByTestId('originalPostHeader')
  const timestamp = within(header).getByTestId('originalPostTimestamp')
  expect(timestamp).toHaveTextContent(/^\d{1,2}:\d{2}.* · .+2026$/)
  fireEvent.press(timestamp)
  expect(mockOpenLink).toHaveBeenCalledWith(
    'https://mu.social/profile/lemonde.fr/post/3abc',
  )
})

it("shows the publisher's post text", () => {
  renderPost()
  expect(
    screen.getByText('Les meubles totems du designer Martin Szekely'),
  ).toBeTruthy()
})

it('reads heading, timestamp, post, then the View on Mu Social button and logo', () => {
  renderPost()
  const order = screen.UNSAFE_root.findAll(
    node =>
      typeof node.type === 'string' &&
      [
        'originalPostHeading',
        'originalPostTimestamp',
        'originalPostText',
        'originalPostViewOnSocial',
        'originalPostLogo',
      ].includes(node.props.testID),
  ).map(node => node.props.testID)
  expect([...new Set(order)]).toEqual([
    'originalPostHeading',
    'originalPostTimestamp',
    'originalPostText',
    'originalPostViewOnSocial',
    'originalPostLogo',
  ])
})

it('opens the post on Mu Social, outside the app', () => {
  renderPost()
  expect(screen.getByText('View on Mu Social')).toBeTruthy()
  mockOpenLink.mockClear()
  fireEvent.press(screen.getByTestId('originalPostViewOnSocial'))
  expect(mockOpenLink).toHaveBeenCalledWith(
    'https://mu.social/profile/lemonde.fr/post/3abc',
  )
})

it('keeps the View on Mu Social button to its label', () => {
  renderPost()
  const button = screen.getByTestId('originalPostViewOnSocial')
  expect(within(button).queryByTestId('brandLogo')).toBeNull()
})

it('brands the box with the Mu Social logo beside the button, which opens the post too', () => {
  renderPost()
  const footer = screen.getByTestId('originalPostFooter')
  expect(within(footer).getByTestId('originalPostViewOnSocial')).toBeTruthy()
  const logo = within(footer).getByTestId('originalPostLogo', {
    includeHiddenElements: true,
  })
  expect(
    within(logo).getByTestId('brandLogo', {includeHiddenElements: true}),
  ).toBeTruthy()
  mockOpenLink.mockClear()
  fireEvent.press(logo)
  expect(mockOpenLink).toHaveBeenCalledWith(
    'https://mu.social/profile/lemonde.fr/post/3abc',
  )
})

it('keeps the logo out of keyboard and screen reader order, since the button opens the same post', () => {
  renderPost()
  const logo = screen.getByTestId('originalPostLogo', {
    includeHiddenElements: true,
  })
  expect(logo.props['aria-hidden']).toBe(true)
  expect(logo.props.importantForAccessibility).toBe('no-hide-descendants')
})

it('can leave the text out when the page already shows it', () => {
  renderPost({showText: false})
  expect(
    screen.queryByText('Les meubles totems du designer Martin Szekely'),
  ).toBeNull()
})

it('shows what the post embeds, such as a quoted post', () => {
  renderPost({children: <Text>Quoted post</Text>})
  expect(screen.getByText('Quoted post')).toBeTruthy()
})
