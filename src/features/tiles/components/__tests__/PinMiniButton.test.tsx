import {render} from '@testing-library/react-native'

const mockUsePinnedTiles = jest.fn(() => [] as string[])
jest.mock('../../pinned', () => ({
  MAX_PINNED: 10,
  pinTile: jest.fn(),
  unpinTile: jest.fn(),
  usePinnedTiles: () => mockUsePinnedTiles(),
}))
jest.mock('#/state/session', () => ({useSession: () => ({hasSession: true})}))
jest.mock('#/alf', () => ({
  useLayoutBreakpoints: () => ({rightNavVisible: true}),
}))
jest.mock('#/components/Button', () => ({
  Button: () => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>pin button</Text>
  },
  ButtonIcon: () => null,
  ButtonText: () => null,
}))
jest.mock('#/components/Toast', () => ({show: jest.fn()}))
jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: () => '', i18n: {_: () => ''}}),
  Trans: () => null,
}))

function load(experimental: boolean) {
  let mod!: typeof import('../PinMiniButton')
  jest.isolateModules(() => {
    jest.doMock('#/features/experimentalWeb/config', () => ({
      EXPERIMENTAL_WEB_ENABLED: experimental,
    }))
    mod = require('../PinMiniButton')
  })
  return mod.PinMiniButton
}

beforeEach(() => mockUsePinnedTiles.mockClear())

describe('PinMiniButton', () => {
  it('is not there, and reads no pins, outside the experimental web build', () => {
    const PinMiniButton = load(false)
    const {toJSON} = render(<PinMiniButton pinKey="x" name="X" />)
    expect(toJSON()).toBeNull()
    expect(mockUsePinnedTiles).not.toHaveBeenCalled()
  })

  it('is there in the experimental web build', () => {
    const PinMiniButton = load(true)
    const {getByText} = render(<PinMiniButton pinKey="x" name="X" />)
    expect(getByText('pin button')).toBeTruthy()
    expect(mockUsePinnedTiles).toHaveBeenCalled()
  })
})
