import {fireEvent, render, screen} from '@testing-library/react-native'

import {StepShell} from '../components/StepShell'

jest.mock('@lingui/react', () => {
  const interpolate = ({
    message,
    values,
  }: {
    message: string
    values?: Record<string, string>
  }) => message.replace(/\{(\w+)\}/g, (_, key: string) => values?.[key] ?? '')
  return {
    useLingui: () => ({_: interpolate, i18n: {_: interpolate}}),
  }
})
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  web: (style: unknown) => style,
  native: () => ({}),
  useBreakpoints: () => ({gtMobile: true, gtTablet: true, gtPhone: true}),
  useTheme: () => ({
    atoms: new Proxy({}, {get: () => ({})}),
    palette: new Proxy({}, {get: () => '#000'}),
  }),
}))
jest.mock('#/components/Button', () => {
  const {Pressable, Text} =
    require('react-native') as typeof import('react-native')
  return {Button: Pressable, ButtonText: Text, ButtonIcon: () => null}
})
jest.mock('#/components/Typography', () => {
  const {Text} = require('react-native') as typeof import('react-native')
  return {Text, H1: Text, P: Text}
})
jest.mock('#/components/Prompt', () => {
  const React = require('react') as typeof import('react')
  const {View, Text, Pressable} =
    require('react-native') as typeof import('react-native')
  return {
    usePromptControl: () => {
      const [isOpen, setOpen] = React.useState(false)
      return {
        isOpen,
        open: () => setOpen(true),
        close: (cb?: () => void) => {
          setOpen(false)
          cb?.()
        },
      }
    },
    Basic: ({
      control,
      title,
      confirmButtonCta,
      cancelButtonCta,
      onConfirm,
    }: {
      control: {isOpen: boolean; close: (cb?: () => void) => void}
      title: string
      confirmButtonCta: string
      cancelButtonCta: string
      onConfirm: () => void
    }) =>
      control.isOpen ? (
        <View>
          <Text>{title}</Text>
          <Pressable
            accessibilityRole="button"
            testID="confirmBtn"
            onPress={() => control.close(onConfirm)}>
            <Text>{confirmButtonCta}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            testID="cancelBtn"
            onPress={() => control.close()}>
            <Text>{cancelButtonCta}</Text>
          </Pressable>
        </View>
      ) : null,
  }
})

function renderShell(count: number | undefined, onContinue = jest.fn()) {
  render(
    <StepShell
      step="topics"
      title="Pick topics"
      count={count}
      confirmDescription="Fewer than 3 topics makes for a thin front page."
      onBack={() => {}}
      onContinue={onContinue}>
      {null}
    </StepShell>,
  )
  return onContinue
}

it('asks “Are you sure?” below 3 and stays on No', () => {
  const onContinue = renderShell(2)
  fireEvent.press(screen.getByTestId('onboardingContinue'))
  expect(screen.getByText('Are you sure?')).toBeTruthy()
  expect(screen.getByText('Yes')).toBeTruthy()
  fireEvent.press(screen.getByTestId('cancelBtn'))
  expect(onContinue).not.toHaveBeenCalled()
  expect(screen.queryByText('Are you sure?')).toBeNull()
})

it('proceeds on Yes', () => {
  const onContinue = renderShell(1)
  fireEvent.press(screen.getByTestId('onboardingContinue'))
  fireEvent.press(screen.getByTestId('confirmBtn'))
  expect(onContinue).toHaveBeenCalledTimes(1)
})

it('continues straight away from 3', () => {
  const onContinue = renderShell(3)
  fireEvent.press(screen.getByTestId('onboardingContinue'))
  expect(onContinue).toHaveBeenCalledTimes(1)
  expect(screen.queryByText('Are you sure?')).toBeNull()
})

it('treats Skip like Continue', () => {
  const onContinue = renderShell(0)
  fireEvent.press(screen.getByTestId('onboardingSkip'))
  expect(screen.getByText('Are you sure?')).toBeTruthy()
  fireEvent.press(screen.getByTestId('confirmBtn'))
  expect(onContinue).toHaveBeenCalledTimes(1)
})

it('never asks on steps without a count', () => {
  const onContinue = renderShell(undefined)
  fireEvent.press(screen.getByTestId('onboardingSkip'))
  expect(onContinue).toHaveBeenCalledTimes(1)
})

it('shows progress through the five steps', () => {
  renderShell(undefined)
  expect(screen.getByLabelText('Step 3 of 5')).toBeTruthy()
})
