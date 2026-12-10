import {renderHook} from '@testing-library/react-native'

import {useOpenTileLink} from './actions'

const mockComposeIntent = jest.fn<void, [unknown]>()
const mockOpenLinkWarning = jest.fn<void, [unknown]>()
const mockOpenSignin = jest.fn<void, []>()
let mockHasSession = true

jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: (d: {message?: string}) => d.message ?? ''}),
}))
jest.mock('#/lib/hooks/useIntentHandler', () => ({
  useComposeIntent: () => mockComposeIntent,
}))
jest.mock('#/lib/hooks/useOpenComposer', () => ({
  useOpenComposer: () => ({openComposer: jest.fn()}),
}))
jest.mock('#/lib/sharing', () => ({shareUrl: jest.fn()}))
jest.mock('#/logger', () => ({logger: {error: jest.fn()}}))
jest.mock('#/state/session', () => ({
  useAppviewClient: () => ({}),
  // As the real one: the action when signed in, the sign-in dialog when not.
  useRequireAuth: () => (fn: () => unknown) => {
    if (mockHasSession) fn()
    else mockOpenSignin()
  },
}))
jest.mock('#/components/dialogs/Context', () => ({
  useGlobalDialogsControlContext: () => ({
    linkWarningDialogControl: {open: mockOpenLinkWarning},
  }),
}))
jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('./availability', () => ({TILES_AVAILABLE: true}))
jest.mock('./author', () => ({fetchIsTrustedTile: jest.fn()}))
jest.mock('./policy', () => ({fetchTilesPaused: jest.fn()}))
jest.mock('./installs', () => ({
  UntrustedTileInstallError: class UntrustedTileInstallError extends Error {},
  useTileInstall: jest.fn(),
}))

/* bsky.app is an app host whatever the brand, mu.social only for Mu. */
const COMPOSE =
  'https://bsky.app/intent/compose?text=Where%20next%3F%20%23mucat%20https%3A%2F%2Fmu.social%2Fmu.social%2Fapp%2F3n3mp4jg26k2v'

beforeEach(() => {
  jest.clearAllMocks()
  mockHasSession = true
})

describe('useOpenTileLink', () => {
  it('opens the composer here for a link to our compose intent', () => {
    const {result} = renderHook(() => useOpenTileLink())
    result.current(COMPOSE)

    expect(mockComposeIntent).toHaveBeenCalledWith({
      text: 'Where next? #mucat https://mu.social/mu.social/app/3n3mp4jg26k2v',
      atUri: null,
      imageUrisStr: null,
      videoUri: null,
    })
    expect(mockOpenLinkWarning).not.toHaveBeenCalled()
  })

  it('asks someone who is signed out to sign in', () => {
    mockHasSession = false
    const {result} = renderHook(() => useOpenTileLink())
    result.current(COMPOSE)

    expect(mockOpenSignin).toHaveBeenCalledTimes(1)
    expect(mockComposeIntent).not.toHaveBeenCalled()
    expect(mockOpenLinkWarning).not.toHaveBeenCalled()
  })

  it.each([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://mu.social/profile/robin.berjon.com/post/3n3mboxrmy22q',
    'https://example.com/intent/compose?text=Hi',
  ])('shows any other link first: %s', href => {
    const {result} = renderHook(() => useOpenTileLink())
    result.current(href)

    expect(mockOpenLinkWarning).toHaveBeenCalledWith({displayText: '', href})
    expect(mockComposeIntent).not.toHaveBeenCalled()
  })
})
