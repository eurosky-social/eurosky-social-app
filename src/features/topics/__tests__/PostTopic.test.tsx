import {beforeAll, describe, expect, it, jest} from '@jest/globals'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {render, screen} from '@testing-library/react-native'

import {PostTopic} from '../components/PostTopic'

jest.mock('../config', () => ({TOPICS_ENABLED: true}))
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
/*
 * The real link needs navigation. This one shows where it leads, so the test
 * can check the address.
 */
jest.mock('#/components/Link', () => {
  const {createElement} = jest.requireActual<typeof import('react')>('react')
  const {Text} =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {
    InlineLinkText: ({
      children,
      to,
      label,
    }: {
      children: React.ReactNode
      to: unknown
      label: string
    }) =>
      createElement(
        Text,
        {accessibilityLabel: label, testID: JSON.stringify(to)},
        children,
      ),
  }
})
jest.mock('react-native-reanimated', () => {
  const {FlatList, View} =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {__esModule: true, default: {FlatList, View}}
})

beforeAll(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

function show(
  record: Parameters<typeof PostTopic>[0]['record'],
  disabled = false,
) {
  return render(
    <I18nProvider i18n={i18n}>
      <PostTopic record={record} disabled={disabled} />
    </I18nProvider>,
  )
}

describe("a post's topic after its author", () => {
  it('shows the topic as its author spelled it, leading to its page', () => {
    show({
      tags: [
        'flashes-app-ln3348nvl89',
        'social.eurosky.topic:Photo of the Day',
      ],
    })
    expect(screen.getByText('›')).toBeTruthy()
    const link = screen.getByLabelText('Topic: Photo of the Day')
    expect(link).toHaveTextContent('Photo of the Day')
    expect(JSON.parse(link.props.testID)).toEqual({
      screen: 'PostTopic',
      params: {topic: 'Photo%20of%20the%20Day'},
    })
  })

  it('shows the topic without a link where the post cannot be opened', () => {
    show({tags: ['social.eurosky.topic:Formula 1']}, true)
    expect(screen.getByText('Formula 1')).toBeTruthy()
    expect(screen.queryByLabelText('Topic: Formula 1')).toBeNull()
  })

  it('shows nothing for a reply: only a thread’s first post has a topic', () => {
    show({
      tags: ['social.eurosky.topic:Photo of the Day'],
      reply: {root: {}, parent: {}},
    })
    expect(screen.queryByTestId('postTopic')).toBeNull()
  })

  it('shows nothing for a post without a topic tag', () => {
    show({tags: ['PhotoOfTheDay']})
    expect(screen.queryByTestId('postTopic')).toBeNull()
    show(undefined)
    expect(screen.queryByTestId('postTopic')).toBeNull()
  })
})
