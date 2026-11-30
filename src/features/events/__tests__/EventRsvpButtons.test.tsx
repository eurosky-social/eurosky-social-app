import {setupI18n} from '@lingui/core'
import {I18nProvider} from '@lingui/react'
import {fireEvent, render} from '@testing-library/react-native'

import {EventRsvpButtons} from '../components/EventRsvpButtons'

let mockHasSession = true
let mockViewerRsvps: {
  isSuccess: boolean
  isError?: boolean
  data?: unknown
  refetch?: () => void
}
const mockMutate = jest.fn()

jest.mock('#/state/session', () => ({
  useSession: () => ({hasSession: mockHasSession}),
  useRequireAuth: () => (fn: () => void) => fn(),
}))
jest.mock('#/lib/haptics', () => ({useHaptics: () => ({tap: () => {}})}))
jest.mock('../queries', () => ({
  useViewerEventRsvp: () => mockViewerRsvps,
  useEventRsvpMutation: () => ({mutate: mockMutate}),
}))
jest.mock('#/alf', () => ({atoms: {}}))
jest.mock('#/components/Button', () => {
  const {Pressable, Text} = require('react-native')
  return {Button: Pressable, ButtonText: Text, ButtonIcon: () => null}
})

const event = {
  uri: 'at://did:plc:host/community.lexicon.calendar.event/1',
  cid: 'cid',
}

function renderButtons() {
  const i18n = setupI18n({locale: 'en', messages: {en: {}}})
  return render(
    <I18nProvider i18n={i18n}>
      <EventRsvpButtons event={event} />
    </I18nProvider>,
  )
}

function isDisabled(testID: string, screen: ReturnType<typeof renderButtons>) {
  const props = screen.getByTestId(testID).props as {
    accessibilityState?: {disabled?: boolean}
  }
  return props.accessibilityState?.disabled === true
}

beforeEach(() => {
  mockHasSession = true
})

describe('EventRsvpButtons', () => {
  it.each([
    ['loading', {isSuccess: false}],
    ['failed', {isSuccess: false, data: undefined}],
  ])('stays disabled while the viewer’s RSVPs are %s', (_state, query) => {
    mockViewerRsvps = query
    const screen = renderButtons()
    expect(isDisabled('eventGoingBtn', screen)).toBe(true)
    expect(isDisabled('eventInterestedBtn', screen)).toBe(true)
  })

  it('offers a retry when they fail to load, and stays disabled', () => {
    const refetch = jest.fn()
    mockViewerRsvps = {isSuccess: false, isError: true, refetch}
    const screen = renderButtons()
    expect(isDisabled('eventGoingBtn', screen)).toBe(true)
    fireEvent.press(screen.getByTestId('eventRsvpRetryBtn'), {
      preventDefault: () => {},
      stopPropagation: () => {},
    })
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('shows no retry while loading or once loaded', () => {
    mockViewerRsvps = {isSuccess: false}
    expect(renderButtons().queryByTestId('eventRsvpRetryBtn')).toBeNull()
    mockViewerRsvps = {isSuccess: true}
    expect(renderButtons().queryByTestId('eventRsvpRetryBtn')).toBeNull()
  })

  it('is enabled once they have loaded', () => {
    mockViewerRsvps = {isSuccess: true, data: undefined}
    const screen = renderButtons()
    expect(isDisabled('eventGoingBtn', screen)).toBe(false)
  })

  it('tells screen readers which RSVP is selected', () => {
    mockViewerRsvps = {
      isSuccess: true,
      data: {status: 'community.lexicon.calendar.rsvp#going', rkeys: ['a']},
    }
    const screen = renderButtons()
    expect(screen.getByTestId('eventGoingBtn')).toBeSelected()
    expect(screen.getByTestId('eventInterestedBtn')).not.toBeSelected()
  })

  it('is enabled signed out, to ask the viewer to sign in', () => {
    mockHasSession = false
    mockViewerRsvps = {isSuccess: false}
    const screen = renderButtons()
    expect(isDisabled('eventGoingBtn', screen)).toBe(false)
  })
})
