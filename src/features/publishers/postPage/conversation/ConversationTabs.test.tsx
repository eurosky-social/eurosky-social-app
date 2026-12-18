import {i18n} from '@lingui/core'
import {fireEvent, render, screen} from '@testing-library/react-native'

import {ConversationTabs} from './ConversationTabs'

jest.mock('@lingui/react', () => ({
  useLingui: () => ({
    _: ({
      message,
      values,
    }: {
      message: string
      values?: Record<string, unknown>
    }) =>
      message.replace(/\{(\w+)\}/g, (_match, key: string) =>
        String(values?.[key]),
      ),
  }),
  Trans: ({message}: {message: string}) => message,
}))
jest.mock('#/components/Button', () => {
  const {createElement} = require('react') as typeof import('react')
  const {Pressable} = require('react-native') as typeof import('react-native')
  return {
    Button: ({children, ...props}: {children: React.ReactNode}) =>
      createElement(Pressable, props, children),
  }
})
jest.mock('#/components/Typography', () => ({
  Text: (require('react-native') as typeof import('react-native')).Text,
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  web: (style: unknown) => style,
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: new Proxy({}, {get: () => '#000'}),
  }),
}))
function renderTabs(
  props: Partial<React.ComponentProps<typeof ConversationTabs>> = {},
) {
  const onTabChange = jest.fn()
  render(
    <ConversationTabs
      tab="replies"
      onTabChange={onTabChange}
      replyCount={23}
      quoteCount={7}
      showShares
      {...props}
    />,
  )
  return {onTabChange}
}

beforeEach(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

it('labels Replies and Quotes with their counts', () => {
  renderTabs()
  expect(screen.getByText('Replies 23')).toBeTruthy()
  expect(screen.getByText('Quotes 7')).toBeTruthy()
  expect(screen.getByText('Shares')).toBeTruthy()
})

it('leaves counts off when there are none', () => {
  renderTabs({replyCount: 0, quoteCount: 0})
  expect(screen.getByText('Replies')).toBeTruthy()
  expect(screen.getByText('Quotes')).toBeTruthy()
})

it('hides Shares when they cannot be shown', () => {
  renderTabs({showShares: false})
  expect(screen.queryByTestId('tab-shares')).toBeNull()
})

it('marks the selected tab for assistive tech', () => {
  renderTabs({tab: 'quotes'})
  expect(screen.getByTestId('tab-quotes').props.accessibilityState).toEqual({
    selected: true,
  })
  expect(screen.getByTestId('tab-replies').props.accessibilityState).toEqual({
    selected: false,
  })
})

it('switches tab when one is pressed', () => {
  const {onTabChange} = renderTabs()
  fireEvent.press(screen.getByTestId('tab-shares'))
  expect(onTabChange).toHaveBeenCalledWith('shares')
})

it('leaves reply ordering to the header menu', () => {
  renderTabs()
  expect(screen.queryByLabelText(/Reply order/)).toBeNull()
  expect(screen.queryByText('Top')).toBeNull()
})
