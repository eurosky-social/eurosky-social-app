import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render, screen, within} from '@testing-library/react-native'

import {useProfileQuery} from '#/state/queries/profile'
import {KnownFollowers} from '#/components/KnownFollowers'
import {PublisherCard} from './PublisherCard'
import {PUBLISHERS} from './publishers'

jest.mock('expo-image', () => ({
  Image: (require('react-native') as typeof import('react-native')).View,
}))
jest.mock('@bsky/sdk/moderation', () => ({
  moderateProfile: () => ({ui: () => ({blur: false})}),
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy(
    {},
    {get: (_target, key) => (key === 'absolute' ? {position: 'absolute'} : {})},
  ),
  web: (style: unknown) => style,
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: new Proxy({}, {get: () => '#000'}),
  }),
}))
jest.mock('#/state/queries/profile', () => ({useProfileQuery: jest.fn()}))
jest.mock('#/state/cache/profile-shadow', () => ({
  useMaybeProfileShadow: (profile: unknown) => profile,
}))
jest.mock('#/state/preferences/moderation-opts', () => ({
  useModerationOpts: () => ({}),
}))
jest.mock('#/view/com/util/numeric/format', () => ({
  formatCount: (_i18n: unknown, n: number) => String(n),
}))
jest.mock('#/view/com/util/UserAvatar', () => ({UserAvatar: () => null}))
jest.mock('#/components/ProfileBadges', () => ({ProfileBadges: () => null}))
jest.mock('#/components/KnownFollowers', () => ({
  KnownFollowers: jest.fn(() => null),
}))
jest.mock('#/features/publishers/FollowButton', () => {
  const {Text} = require('react-native') as typeof import('react-native')
  return {PublisherFollowButton: () => <Text>Follow</Text>}
})
jest.mock('#/components/Link', () => {
  const {createElement} = require('react') as typeof import('react')
  const {View} = require('react-native') as typeof import('react-native')
  return {
    Link: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(View, props, children),
  }
})
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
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

function renderCard(
  props: Partial<React.ComponentProps<typeof PublisherCard>> = {},
) {
  return render(
    <I18nProvider i18n={i18n}>
      <PublisherCard did={PUBLISHER.did} {...props} />
    </I18nProvider>,
  )
}

const profile = {
  did: PUBLISHER.did,
  handle: 'wired.com',
  displayName: 'WIRED',
  description: 'For Future Reference.',
  avatar: 'https://example.com/avatar.jpg',
  banner: 'https://example.com/banner.jpg',
  followersCount: 491800,
  followsCount: 12,
  postsCount: 5300,
  viewer: {},
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  jest.mocked(useProfileQuery).mockReturnValue({data: profile} as never)
})

it('shows the publisher with handle, bio and follow control', () => {
  renderCard()
  expect(screen.getByText(PUBLISHER.name)).toBeTruthy()
  expect(screen.getByText(/@wired\.com/)).toBeTruthy()
  expect(screen.getByText('For Future Reference.')).toBeTruthy()
  expect(screen.getByText('Follow')).toBeTruthy()
})

it('shows following, follower and post counts', () => {
  renderCard()
  const stats = screen.getByTestId('publisherCardStats')
  expect(stats).toHaveTextContent(/12\s*following/)
  expect(stats).toHaveTextContent(/491800\s*followers/)
  expect(stats).toHaveTextContent(/5300\s*posts/)
})

it('shows the cover image when the publisher has one', () => {
  renderCard()
  expect(screen.getByTestId('publisherCardCover')).toBeTruthy()
})

it('as a byline, leaves out the cover and says it is the publisher', () => {
  renderCard({framed: true})
  expect(screen.queryByTestId('publisherCardCover')).toBeNull()
  expect(screen.getByTestId('publisherCardHeading')).toHaveTextContent(
    'Published by',
  )
  expect(screen.getByText(PUBLISHER.name)).toBeTruthy()
  expect(screen.getByText('Follow')).toBeTruthy()
})

it('leaves out the cover image when there is none', () => {
  jest
    .mocked(useProfileQuery)
    .mockReturnValue({data: {...profile, banner: undefined}} as never)
  renderCard()
  expect(screen.queryByTestId('publisherCardCover')).toBeNull()
})

it('shows which of your connections follow the publisher', () => {
  renderCard()
  expect(jest.mocked(KnownFollowers).mock.calls[0][0].profile).toBe(profile)
})

it('can hide the follow control, e.g. on your own account', () => {
  renderCard({hideFollow: true})
  expect(screen.queryByText('Follow')).toBeNull()
})

it('opens the publisher page from anywhere on the card', () => {
  renderCard()
  const link = screen.getByTestId(`publisher-${PUBLISHER.id}`)
  expect(link.props.to).toEqual({
    screen: 'Publisher',
    params: {publisher: PUBLISHER.id},
  })
  expect(link.props.label).toBe(PUBLISHER.name)
  expect(link.props.style).toEqual(
    expect.arrayContaining([expect.objectContaining({position: 'absolute'})]),
  )
})

it('underlines the name and dims the cover while hovered, like news cards', () => {
  renderCard()
  const name = screen.getByText(PUBLISHER.name)
  expect(screen.queryByTestId('publisherCardCoverDim')).toBeNull()
  fireEvent(screen.getByTestId(`publisher-${PUBLISHER.id}`), 'hoverIn')
  expect(screen.getByText(PUBLISHER.name).props.style).toEqual(
    expect.arrayContaining([{textDecorationLine: 'underline'}]),
  )
  expect(screen.getByTestId('publisherCardCoverDim')).toBeTruthy()
  fireEvent(screen.getByTestId(`publisher-${PUBLISHER.id}`), 'hoverOut')
  expect(screen.queryByTestId('publisherCardCoverDim')).toBeNull()
  expect(name).toBeTruthy()
})

it('treats the bio as part of the card, so a click on it opens the publisher', () => {
  renderCard()
  const bio = screen.getByTestId('publisherCardDescription')
  expect(bio.props.disableLinks).toBe(true)
  let ancestor = bio.parent
  while (ancestor && ancestor.props.pointerEvents !== 'none') {
    ancestor = ancestor.parent
  }
  expect(ancestor).toBeTruthy()
})

it('keeps Follow as its own control, outside the card link', () => {
  renderCard()
  const link = screen.getByTestId(`publisher-${PUBLISHER.id}`)
  expect(within(link).queryByText('Follow')).toBeNull()
  expect(screen.getByText('Follow')).toBeTruthy()
})
