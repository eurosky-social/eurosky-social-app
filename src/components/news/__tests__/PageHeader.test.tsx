import {Text} from 'react-native'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render} from '@testing-library/react-native'

import {PageHeader} from '../PageHeader'

const mockBreakpoints = {gtMobile: true}
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({})}),
  useTheme: () => ({atoms: new Proxy({}, {get: () => ({})})}),
  useBreakpoints: () => mockBreakpoints,
  web: () => ({}),
}))
jest.mock('#/components/icons/Arrow', () => ({
  ArrowLeft_Stroke2_Corner0_Rounded: () => null,
}))
jest.mock('#/components/Link', () => ({
  Link: ({
    children,
    testID,
  }: {
    children: (state: {hovered: boolean; pressed: boolean}) => React.ReactNode
    testID?: string
  }) => {
    const {View} = require('react-native') as typeof import('react-native')
    return (
      <View testID={testID}>{children({hovered: false, pressed: false})}</View>
    )
  },
}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
jest.mock('#/state/shell/tick-every-minute', () => ({
  useTickEveryMinute: () => 0,
}))

/* The time-ago plurals use the global instance. */
i18n.loadAndActivate({locale: 'en-GB', messages: {}})
const NOW = new Date(2026, 11, 15, 9, 30)

function renderHeader(props: Partial<React.ComponentProps<typeof PageHeader>>) {
  return render(
    <I18nProvider i18n={i18n}>
      <PageHeader title="Watch" now={NOW} {...props} />
    </I18nProvider>,
  )
}

describe('PageHeader', () => {
  afterEach(() => {
    mockBreakpoints.gtMobile = true
  })

  it('shows the date line, the page name and the description', () => {
    const {getByTestId} = renderHeader({
      description: 'Video from the publications on Mu News.',
    })
    expect(getByTestId('newsPageHeader-date')).toHaveTextContent(
      'Tuesday 15 December',
    )
    expect(getByTestId('newsPageHeader-title')).toHaveTextContent('Watch')
    expect(getByTestId('newsPageHeader-description')).toHaveTextContent(
      'Video from the publications on Mu News.',
    )
  })

  it('leaves out the description when a page has none', () => {
    const {queryByTestId} = renderHeader({})
    expect(queryByTestId('newsPageHeader-description')).toBeNull()
  })

  it('adds the edition and when the page updated to the date line', () => {
    const {getByTestId} = renderHeader({
      dateNote: 'Morning edition',
      updatedAt: NOW.getTime() - 4 * 60_000,
    })
    expect(getByTestId('newsPageHeader-date')).toHaveTextContent(
      'Tuesday 15 December · Morning edition · Updated 4 minutes ago',
    )
  })

  it('says “just now” within the first minute', () => {
    const {getByTestId} = renderHeader({updatedAt: NOW.getTime() - 20_000})
    expect(getByTestId('newsPageHeader-date')).toHaveTextContent(
      'Updated just now',
      {exact: false},
    )
  })

  it('shows nothing about updating before the first load', () => {
    const {getByTestId} = renderHeader({})
    expect(getByTestId('newsPageHeader-date')).not.toHaveTextContent(
      'Updated',
      {exact: false},
    )
  })

  it('places the page’s own extras: action, aside and what goes below', () => {
    const {getByText} = renderHeader({
      action: <Text>Edit</Text>,
      aside: <Text>12°</Text>,
      children: <Text>Search publications</Text>,
    })
    expect(getByText('Edit')).toBeTruthy()
    expect(getByText('12°')).toBeTruthy()
    expect(getByText('Search publications')).toBeTruthy()
  })

  it('keeps the date line to one short line on phones', () => {
    mockBreakpoints.gtMobile = false
    const {getByTestId} = renderHeader({
      dateNote: 'Morning edition',
      updatedAt: NOW.getTime() - 4 * 60_000,
    })
    expect(getByTestId('newsPageHeader-date')).toHaveTextContent(
      'Tue 15 Dec · Morning edition',
    )
  })

  it('puts a way back in place of the date line', () => {
    const {getByTestId, queryByTestId} = renderHeader({
      back: {to: '/publications', label: 'Back', text: 'Publications'},
    })
    expect(getByTestId('newsPageHeader-back')).toHaveTextContent('Publications')
    expect(queryByTestId('newsPageHeader-date')).toBeNull()
  })
})
