import {render} from '@testing-library/react-native'

import {NewsHomeScreen} from './index'

jest.mock('#/screens/TodayScreen', () => ({
  TodayScreen: () => {
    const {View} = require('react-native') as typeof import('react-native')
    return <View testID="todayScreen" />
  },
}))

it('opens Today', () => {
  const {getByTestId} = render(<NewsHomeScreen />)
  expect(getByTestId('todayScreen')).toBeTruthy()
})
