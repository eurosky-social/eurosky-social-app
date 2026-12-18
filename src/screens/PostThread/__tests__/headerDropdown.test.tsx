import {i18n} from '@lingui/core'
import {fireEvent, render, screen} from '@testing-library/react-native'

import {HeaderDropdown} from '../components/HeaderDropdown'

jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: ({message}: {message: string}) => message}),
  Trans: ({message}: {message: string}) => message,
}))
jest.mock('#/analytics', () => ({
  useAnalytics: () => ({metric: jest.fn()}),
}))
jest.mock('#/components/icons/SettingsSlider', () => ({
  SettingsSliderVertical_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/Button', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Pressable} = require('react-native') as typeof import('react-native')
  return {
    Button: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(Pressable, props, children),
    ButtonIcon: () => null,
  }
})
jest.mock('#/components/Menu', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Pressable, Text, View} =
    require('react-native') as typeof import('react-native')
  return {
    Root: View,
    Trigger: ({
      children,
    }: {
      children: (state: {props: {onPress: () => void}}) => React.ReactNode
    }) => children({props: {onPress: () => {}}}),
    Outer: View,
    Group: View,
    Divider: () => null,
    LabelText: Text,
    Item: ({
      label,
      onPress,
      children,
    }: {
      label: string
      onPress: () => void
      children: React.ReactNode
    }) =>
      createElement(Pressable, {accessibilityLabel: label, onPress}, children),
    ItemText: Text,
    ItemRadio: ({selected}: {selected: boolean}) =>
      createElement(View, {testID: selected ? 'radio-on' : 'radio-off'}),
  }
})

function renderMenu(
  props: Partial<React.ComponentProps<typeof HeaderDropdown>> = {},
) {
  return render(
    <HeaderDropdown
      sort="top"
      setSort={jest.fn()}
      view="linear"
      setView={jest.fn()}
      {...props}
    />,
  )
}

/** Whether the radio inside the menu item with this label is selected. */
function isSelected(label: string) {
  return !!screen
    .getByLabelText(label)
    .findAll(node => node.props.testID === 'radio-on').length
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

it('offers no Most liked sorting by default', () => {
  renderMenu()
  expect(screen.queryByLabelText('Most liked replies first')).toBeNull()
})

it('offers Most liked sorting when the page supports it', () => {
  const onSelect = jest.fn()
  renderMenu({mostLiked: {selected: false, onSelect}})
  fireEvent.press(screen.getByLabelText('Most liked replies first'))
  expect(onSelect).toHaveBeenCalled()
})

it('shows Most liked as the selected order instead of Top', () => {
  renderMenu({mostLiked: {selected: true, onSelect: jest.fn()}})
  expect(isSelected('Most liked replies first')).toBe(true)
  expect(isSelected('Top replies first')).toBe(false)
})
