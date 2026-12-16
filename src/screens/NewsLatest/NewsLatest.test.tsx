import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render, screen} from '@testing-library/react-native'

import {NewsLatestScreen} from './index'

jest.mock('#/lib/hooks/useSetTitle', () => ({
  useSetTitle: (title: string) => mockTitle(title),
}))
jest.mock('#/components/Layout', () => {
  const {View} = require('react-native') as typeof import('react-native')
  return {
    Screen: ({children}: React.PropsWithChildren<{}>) => (
      <View>{children}</View>
    ),
  }
})
jest.mock('#/screens/NewsHome/Stories', () => ({
  NewsStories: ({mode, header}: {mode: string; header: {title: string}}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return (
      <Text testID="newsStories" accessibilityHint={mode}>
        {header.title}
      </Text>
    )
  },
}))

const mockTitle = jest.fn()

it('titles the page Latest, like its menu item, and shows every story in latest mode', () => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
  render(
    <I18nProvider i18n={i18n}>
      <NewsLatestScreen />
    </I18nProvider>,
  )
  expect(mockTitle).toHaveBeenCalledWith('Latest')
  expect(screen.getByTestId('newsStories')).toHaveTextContent('Latest')
  expect(screen.getByTestId('newsStories').props.accessibilityHint).toBe(
    'latest',
  )
})
