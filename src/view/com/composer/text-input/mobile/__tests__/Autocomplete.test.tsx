import {describe, expect, it, jest} from '@jest/globals'
import {render, screen} from '@testing-library/react-native'

import {
  type AutocompleteItem,
  type useAutocomplete,
} from '#/components/Autocomplete'
import {Autocomplete} from '../Autocomplete'

const mockUseAutocomplete = jest.fn<typeof useAutocomplete>()

jest.mock('#/components/Autocomplete', () => ({
  useAutocomplete: (...args: Parameters<typeof useAutocomplete>) =>
    mockUseAutocomplete(...args),
}))
jest.mock('react-native-reanimated', () => {
  const animation = {duration: () => animation}
  return {
    __esModule: true,
    default: {
      View: jest.requireActual<{View: unknown}>('react-native').View,
    },
    FadeInDown: animation,
    FadeOut: animation,
  }
})
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  platform: () => undefined,
  useTheme: () => ({atoms: new Proxy({}, {get: () => ({})})}),
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<{Text: unknown}>('react-native').Text,
}))
jest.mock('#/components/ProfileBadges', () => ({ProfileBadges: () => null}))
jest.mock('#/view/com/util/UserAvatar', () => ({UserAvatar: () => null}))
jest.mock('#/lib/custom-animations/PressableScale', () => ({
  PressableScale: jest.requireActual<{Pressable: unknown}>('react-native')
    .Pressable,
}))
jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: () => ''}),
  Trans: () => null,
}))

function profiles(count: number): AutocompleteItem[] {
  return Array.from({length: count}, (_, i) => ({
    key: `did:plc:${i}`,
    type: 'profile' as const,
    value: `@user${i}.test`,
    profile: {
      $type: 'app.bsky.actor.defs#profileViewBasic' as const,
      did: `did:plc:${i}`,
      handle: `user${i}.test`,
    } as never,
  }))
}

function mockItems(items: AutocompleteItem[]) {
  mockUseAutocomplete.mockReturnValue({query: '', items, isFetching: false})
}

describe('composer autocomplete on native', () => {
  it('asks for 8 profiles and shows 5', () => {
    mockItems(profiles(8))
    render(
      <Autocomplete
        active={{type: 'profile', query: 'user'}}
        onSelect={() => {}}
      />,
    )

    expect(mockUseAutocomplete).toHaveBeenLastCalledWith(
      expect.objectContaining({type: 'profile', query: 'user', limit: 8}),
    )
    expect(screen.getAllByTestId('autocompleteButton')).toHaveLength(5)
  })

  it('asks for 5 emojis', () => {
    mockItems([])
    render(
      <Autocomplete
        active={{type: 'emoji', query: 'smile'}}
        onSelect={() => {}}
      />,
    )

    expect(mockUseAutocomplete).toHaveBeenLastCalledWith(
      expect.objectContaining({type: 'emoji', query: 'smile', limit: 5}),
    )
  })

  it('renders nothing while inactive', () => {
    mockItems(profiles(8))
    render(<Autocomplete active={null} onSelect={() => {}} />)

    expect(screen.queryAllByTestId('autocompleteButton')).toHaveLength(0)
  })
})
