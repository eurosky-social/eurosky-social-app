import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render} from '@testing-library/react-native'

import {useIsSupporter} from '#/features/supporter'
import {SupporterBadge, VerificationAndSupporterBadges} from './SupporterBadge'

jest.mock('#/config/brand', () => ({BRAND: {name: 'Mu'}}))
jest.mock('#/lib/constants', () => ({
  HITSLOP_20: {top: 20, bottom: 20, left: 20, right: 20},
}))
jest.mock('#/features/supporter', () => ({useIsSupporter: jest.fn()}))
jest.mock('#/components/verification/VerificationCheckButton', () => ({
  VerificationCheckButton: (props: object) => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="verificationButton" {...props} />
  },
}))
jest.mock('#/alf', () => ({
  atoms: {align_center: {}, justify_center: {}},
  useTheme: () => ({
    atoms: {
      text_contrast_medium: {color: '#555555'},
      bg: {backgroundColor: '#ffffff'},
    },
  }),
}))
jest.mock('#/components/icons/BrandLogo', () => ({
  BrandLogo: (props: object) => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="brandLogo" {...props} />
  },
}))
jest.mock('#/components/Tooltip', () => {
  const React = require('react') as typeof import('react')
  const {Text} = require('react-native') as typeof import('react-native')
  const Context = React.createContext(false)
  return {
    Outer: ({
      children,
      visible,
    }: {
      children: React.ReactNode
      visible: boolean
    }) => React.createElement(Context.Provider, {value: visible}, children),
    Target: ({children}: {children: React.ReactNode}) => children,
    BubbleText: ({children}: {children: React.ReactNode}) =>
      React.useContext(Context)
        ? React.createElement(Text, {}, children)
        : null,
  }
})

const i18n = setupI18n({locale: 'en', messages: {en: {}}})
function wrapper({children}: {children: React.ReactNode}) {
  return <I18nProvider i18n={i18n}>{children}</I18nProvider>
}

it('renders the brand mark in neutral colours at the check size', () => {
  const screen = render(<SupporterBadge width={16} />, {wrapper})
  expect(screen.getByRole('image', {name: 'Mu supporter'})).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
  const logo = screen.getByTestId('brandLogo')
  expect(logo.props.fill).toBe('#ffffff')
  expect(logo.props.size).toBeCloseTo(16 * 0.875 * 0.78)
  expect(screen.getByTestId('supporterMarkTile').props.style).toEqual(
    expect.arrayContaining([
      expect.objectContaining({width: 14, backgroundColor: '#555555'}),
    ]),
  )
})

it('explains the badge without activating a surrounding profile link', () => {
  const screen = render(<SupporterBadge width={18} interactive />, {wrapper})
  const event = {preventDefault: jest.fn(), stopPropagation: jest.fn()}
  fireEvent.press(screen.getByRole('button', {name: 'Mu supporter'}), event)
  expect(event.preventDefault).toHaveBeenCalled()
  expect(event.stopPropagation).toHaveBeenCalled()
  expect(
    screen.getByText(
      'This person supports Mu\u00a0– this mark is not identity verification.',
    ),
  ).toBeTruthy()
})

it('follows a standalone check with the mark and splits the hit area', () => {
  const profile = {
    did: 'did:plc:outlet',
    handle: 'outlet.test',
  } as unknown as Parameters<
    typeof VerificationAndSupporterBadges
  >[0]['profile']
  jest.mocked(useIsSupporter).mockReturnValue(false)
  const nonmember = render(
    <VerificationAndSupporterBadges profile={profile} width={18} />,
    {wrapper},
  )
  expect(useIsSupporter).toHaveBeenCalledWith('did:plc:outlet')
  expect(nonmember.queryByTestId('supporterBadge')).toBeNull()
  expect(nonmember.getByTestId('verificationButton').props).toMatchObject({
    hitSlop: {right: 20},
  })
  nonmember.unmount()

  jest.mocked(useIsSupporter).mockReturnValue(true)
  const member = render(
    <VerificationAndSupporterBadges profile={profile} width={18} />,
    {wrapper},
  )
  expect(member.getByTestId('verificationButton').props).toMatchObject({
    hitSlop: {right: 4},
  })
  expect(
    member.getByRole('button', {name: 'Mu supporter'}).props,
  ).toMatchObject({hitSlop: {top: 20, bottom: 20, left: 4, right: 20}})
})
