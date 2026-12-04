import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {act, render} from '@testing-library/react-native'

import {PUBLISHERS} from '#/features/publishers/publishers'
import {
  createPublisherRegistry,
  setPublisherRegistry,
} from '#/features/publishers/registry'
import {FollowingNews} from './Following'

let mockProfiles: {
  did: string
  handle: string
  displayName: string
  viewer: {following?: string}
}[] = PUBLISHERS.map(publisher => ({
  did: publisher.did,
  handle: publisher.domain,
  displayName: publisher.name,
  viewer: {},
}))
let mockError = false
const mockStories = jest.fn()
const mockBatches = jest.fn<void, [string[][]]>()
jest.mock('#/state/queries/profile', () => ({
  PROFILES_BATCH_SIZE: 25,
  useProfilesBatchQueries: (args: {batches: string[][]}) => {
    mockBatches(args.batches)
    return {
      profiles: mockProfiles,
      isPending: false,
      isError: mockError,
      refetch: jest.fn(),
    }
  },
}))
jest.mock('#/state/cache/profile-shadow', () => ({
  useProfileShadows: (profiles: unknown) => profiles,
}))
jest.mock('#/state/preferences/moderation-opts', () => ({
  useModerationOpts: () => ({}),
}))
jest.mock('@bsky/sdk/moderation', () => ({
  moderateProfile: () => ({ui: () => ({filter: false})}),
}))
jest.mock('#/components/ProfileCard', () => ({
  Header: (require('react-native') as typeof import('react-native')).View,
  Avatar: () => null,
  NameAndHandle: () => null,
}))
jest.mock('#/features/publishers/FollowButton', () => ({
  PublisherFollowButton: (props: object) => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="suggestedFollow" {...props} />
  },
}))
jest.mock('#/components/Layout', () => ({
  Content: (require('react-native') as typeof import('react-native')).View,
}))
jest.mock('#/components/Link', () => ({
  Link: (props: object) => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="seeAllLink" {...props} />
  },
}))
jest.mock('#/components/Loader', () => ({Loader: () => null}))
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/components/Button', () => ({
  Button: (require('react-native') as typeof import('react-native')).View,
  ButtonText: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/alf', () => ({atoms: new Proxy({}, {get: () => ({})})}))
jest.mock('./Stories', () => ({
  NewsStories: ({publisherDids}: {publisherDids: string[]}) => {
    mockStories(publisherDids)
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="followingStories" />
  },
}))
beforeEach(() => {
  mockError = false
  mockStories.mockClear()
  mockProfiles = PUBLISHERS.map(publisher => ({
    did: publisher.did,
    handle: publisher.domain,
    displayName: publisher.name,
    viewer: {},
  }))
  i18n.loadAndActivate({locale: 'en', messages: {}})
})
function root() {
  return (
    <I18nProvider i18n={i18n}>
      <FollowingNews header={null} />
    </I18nProvider>
  )
}
it('offers three real publishers and a directory link without fetching the all-publisher feed', () => {
  const view = render(root())
  expect(view.getAllByTestId('suggestedFollow')).toHaveLength(3)
  expect(view.getByTestId('seeAllLink').props.to).toEqual({
    screen: 'PublisherDirectory',
  })
  expect(mockStories).not.toHaveBeenCalled()
})
it('passes only followed publishers to the reader and returns to suggestions after unfollow', () => {
  mockProfiles[1].viewer.following = 'at://follow/one'
  const view = render(root())
  expect(mockStories).toHaveBeenLastCalledWith([PUBLISHERS[1].did])
  expect(view.getByTestId('followingStories')).toBeTruthy()
  mockProfiles = mockProfiles.map(profile => ({...profile, viewer: {}}))
  view.rerender(root())
  expect(view.queryByTestId('followingStories')).toBeNull()
  expect(view.getAllByTestId('suggestedFollow')).toHaveLength(3)
})
it('shows the error, not a feed of part of the follows, when a batch of profiles fails', () => {
  mockError = true
  mockProfiles[1].viewer.following = 'at://follow/one'
  const view = render(root())
  expect(view.getByText('Couldn’t load publishers.')).toBeTruthy()
  expect(mockStories).not.toHaveBeenCalled()
})
it('shows an error rather than claiming the account follows no publishers', () => {
  mockError = true
  const view = render(root())
  expect(view.getByText('Couldn’t load publishers.')).toBeTruthy()
  expect(
    view.queryByText('Follow publishers to see their stories here.'),
  ).toBeNull()
})

describe("with the API's outlets", () => {
  const outlets = Array.from({length: 60}, (_, index) => ({
    id: `outlet-${index}`,
    name: `Outlet ${index}`,
    domain: `outlet-${index}.test`,
    did: `did:plc:outlet${index}`,
  }))
  afterEach(() => act(() => setPublisherRegistry(createPublisherRegistry())))

  it('reads every registry publisher in batches, so following any of them counts', () => {
    setPublisherRegistry(createPublisherRegistry(outlets))
    mockProfiles = [
      {
        did: outlets[40].did,
        handle: 'outlet.test',
        displayName: 'Outlet',
        viewer: {following: 'at://follow/one'},
      },
    ]
    render(root())
    const batches = mockBatches.mock.lastCall?.[0] ?? []
    expect(batches.flat()).toHaveLength(outlets.length + PUBLISHERS.length)
    expect(batches.map(batch => batch.length).slice(0, 3)).toEqual([25, 25, 25])
    expect(mockStories).toHaveBeenLastCalledWith([outlets[40].did])
  })
  it('asks for nothing and shows no suggestions until the registry has settled', () => {
    setPublisherRegistry(createPublisherRegistry(undefined, true))
    mockProfiles[1].viewer.following = 'at://follow/one'
    const view = render(root())
    expect(mockBatches).toHaveBeenLastCalledWith([])
    expect(mockStories).not.toHaveBeenCalled()
    expect(view.queryByTestId('suggestedFollow')).toBeNull()
  })
})
