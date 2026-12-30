import {beforeAll, beforeEach, describe, expect, it, jest} from '@jest/globals'
import {i18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render, screen} from '@testing-library/react-native'

import {type TopicView} from '../client'
import {ComposerTopic} from '../components/ComposerTopic'
import {chosenTopic, NEW_TOPIC_DRAFT, type TopicDraft} from '../draft'

const mockSuggestions = jest.fn<(typed: string) => {data?: TopicView[]}>()
const mockKnown =
  jest.fn<(topic: string | undefined) => {data?: TopicView | null}>()
jest.mock('../queries', () => ({
  useTopicSuggestionsQuery: (typed: string) => mockSuggestions(typed),
  useTopicQuery: (topic: string | undefined) => mockKnown(topic),
}))
/*
 * The real button pulls in Reanimated. This one keeps what the field relies
 * on: a press, a label, and children that can depend on the press state.
 */
jest.mock('#/components/Button', () => {
  const {createElement} = jest.requireActual<typeof import('react')>('react')
  const {Pressable} =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {
    Button: ({
      children,
      label,
      onPress,
      testID,
    }: {
      children:
        | React.ReactNode
        | ((state: {hovered: boolean; pressed: boolean}) => React.ReactNode)
      label: string
      onPress: () => void
      testID?: string
    }) =>
      createElement(
        Pressable,
        {accessibilityLabel: label, onPress, testID},
        typeof children === 'function'
          ? children({hovered: false, pressed: false})
          : children,
      ),
    ButtonIcon: () => null,
  }
})
jest.mock('#/components/Typography', () => ({
  Text: jest.requireActual<typeof import('react-native')>('react-native').Text,
}))
// Pulled in by the design system's layout helpers; nothing here animates.
jest.mock('react-native-reanimated', () => {
  const {FlatList, View} =
    jest.requireActual<typeof import('react-native')>('react-native')
  return {__esModule: true, default: {FlatList, View}}
})
// Suggestions are asked for at once, not after a pause in typing.
jest.mock('#/lib/hooks/useDebouncedValue', () => ({
  useDebouncedValue: <T,>(value: T) => value,
}))

function view(topic: string, count = 0): TopicView {
  return {
    topic: topic.toLowerCase().replace(/[\s']/g, ''),
    displayName: topic,
    tag: `social.eurosky.topic:${topic}`,
    postCount: count,
    authorCount: Math.ceil(count / 3),
    topicPostCount: count,
  }
}

beforeAll(() => {
  i18n.loadAndActivate({locale: 'en', messages: {}})
})

beforeEach(() => {
  mockSuggestions.mockReset().mockReturnValue({data: []})
  mockKnown.mockReset().mockReturnValue({data: undefined})
})

function setup(topic: TopicDraft) {
  const onChange = jest.fn<(value: string) => void>()
  const onKnownSpelling = jest.fn<(displayName: string) => void>()
  const onDone = jest.fn<() => void>()
  render(
    <I18nProvider i18n={i18n}>
      <ComposerTopic
        authorName="Sebastian"
        topic={topic}
        onChange={onChange}
        onKnownSpelling={onKnownSpelling}
        onDone={onDone}
      />
    </I18nProvider>,
  )
  return {onChange, onKnownSpelling, onDone}
}

describe("the composer's topic field", () => {
  it('shows "Name › Add a topic" for a thread without a topic', () => {
    setup(NEW_TOPIC_DRAFT)
    expect(screen.getByText('Sebastian')).toBeTruthy()
    expect(screen.getByPlaceholderText('Add a topic')).toBeTruthy()
    expect(screen.queryByTestId('composerTopicSuggestion')).toBeNull()
  })

  it('says what a topic is for while the empty field has the focus', () => {
    setup(NEW_TOPIC_DRAFT)
    expect(screen.queryByTestId('composerTopicExplanation')).toBeNull()

    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')
    expect(screen.getByTestId('composerTopicExplanation')).toBeTruthy()
    expect(
      screen.getByText(
        "Name what your post is about, like “Photography” or “Formula 1”. People find it on that topic's page.",
      ),
    ).toBeTruthy()
    expect(screen.queryByTestId('composerTopicNew')).toBeNull()
  })

  it('also explains topics for a field holding nothing a topic can be', () => {
    setup(chosenTopic('???'))
    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')
    expect(screen.getByTestId('composerTopicExplanation')).toBeTruthy()
    expect(screen.queryByTestId('composerTopicNew')).toBeNull()
  })

  it('hands on what is typed, spaces included', () => {
    const {onChange} = setup(NEW_TOPIC_DRAFT)
    fireEvent.changeText(
      screen.getByTestId('composerTopicInput'),
      'Photo of the',
    )
    expect(onChange).toHaveBeenCalledWith('Photo of the')
  })

  it('stops at 40 characters', () => {
    const {onChange} = setup(NEW_TOPIC_DRAFT)
    fireEvent.changeText(
      screen.getByTestId('composerTopicInput'),
      'x'.repeat(45),
    )
    expect(onChange).toHaveBeenCalledWith('x'.repeat(40))
  })

  it('suggests topics while typing, and offers to tag a new one', () => {
    mockSuggestions.mockReturnValue({data: [view('Photo Clean', 66)]})
    const {onChange, onDone} = setup(chosenTopic('Photo Clea'))
    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')

    expect(mockSuggestions).toHaveBeenLastCalledWith('Photo Clea')
    expect(screen.getByText('Photo Clean')).toBeTruthy()
    expect(screen.getByText('66 posts · 22 people this week')).toBeTruthy()
    expect(screen.getByText('Tag new topic')).toBeTruthy()
    expect(screen.queryByTestId('composerTopicExplanation')).toBeNull()

    fireEvent.press(screen.getByTestId('composerTopicNew'))
    expect(onChange).toHaveBeenLastCalledWith('Photo Clea')
    expect(onDone).toHaveBeenCalled()
  })

  it('takes a suggestion as the topic people know it by', () => {
    mockSuggestions.mockReturnValue({
      data: [view('Photo of the Day', 120), view('Photography', 80)],
    })
    const {onChange, onDone} = setup(chosenTopic('photo'))
    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')
    fireEvent.press(screen.getAllByTestId('composerTopicSuggestion')[0])
    expect(onChange).toHaveBeenLastCalledWith('Photo of the Day')
    expect(onDone).toHaveBeenCalled()
  })

  it('offers no new topic for one that exists as typed', () => {
    mockSuggestions.mockReturnValue({data: [view('Photography', 80)]})
    setup(chosenTopic('photography'))
    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')
    expect(screen.getByText('Photography')).toBeTruthy()
    expect(screen.queryByTestId('composerTopicNew')).toBeNull()
  })

  it('still offers a new topic, and nothing else, while the service is down', () => {
    mockSuggestions.mockReturnValue({data: undefined})
    setup(chosenTopic('Photo Clea'))
    fireEvent(screen.getByTestId('composerTopicInput'), 'focus')
    expect(screen.queryByTestId('composerTopicSuggestion')).toBeNull()
    expect(screen.getByTestId('composerTopicNew')).toBeTruthy()
  })

  it('shows no suggestions until the field is used', () => {
    mockSuggestions.mockReturnValue({data: [view('Photo Clean', 66)]})
    setup({value: 'PhotoClean', followsHashtag: true})
    expect(screen.queryByTestId('composerTopicSuggestion')).toBeNull()
  })

  it('shows a topic taken from a hashtag by the name people know it by', () => {
    mockKnown.mockReturnValue({data: view('Photo of the Day', 120)})
    const {onKnownSpelling} = setup({
      value: 'PhotoOfTheDay',
      followsHashtag: true,
    })
    expect(mockKnown).toHaveBeenLastCalledWith('PhotoOfTheDay')
    expect(onKnownSpelling).toHaveBeenCalledWith('Photo of the Day')
  })

  it("doesn't look up a topic the writer typed", () => {
    setup(chosenTopic('Formula 1'))
    expect(mockKnown).toHaveBeenLastCalledWith(undefined)
  })

  it('removes the topic', () => {
    const {onChange} = setup({value: 'PhotoOfTheDay', followsHashtag: true})
    fireEvent.press(screen.getByLabelText('Remove topic'))
    expect(onChange).toHaveBeenCalledWith('')
  })
})
