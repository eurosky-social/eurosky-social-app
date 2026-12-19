import {render, screen} from '@testing-library/react-native'

import {DesktopRightNav} from './RightNav'

jest.mock('@lingui/react', () => ({
  useLingui: () => ({_: jest.fn()}),
  Trans: ({message}: {message?: string}) => message ?? null,
}))
jest.mock('@react-navigation/native', () => ({
  useNavigationState: (selector: (state: unknown) => unknown) => selector({}),
}))
jest.mock('#/lib/routes/helpers', () => ({
  getCurrentRoute: () => ({params: {view: mockView}}),
}))
jest.mock('#/state/session', () => ({
  useSession: () => ({hasSession: true}),
}))
jest.mock('#/alf', () => ({
  atoms: new Proxy({}, {get: () => ({transform: []})}),
  tokens: {space: {lg: 16}},
  useGutters: () => ({paddingBottom: 0, paddingLeft: 16}),
  useBreakpoints: () => ({gtMobile: true}),
  useLayoutBreakpoints: () => ({rightNavVisible: true}),
  useTheme: () => ({atoms: {}}),
  web: () => ({}),
}))
jest.mock('#/features/newsFeed/config', () => ({
  get NEWS_V2_ENABLED() {
    return mockNewsV2Enabled
  },
}))
jest.mock('#/features/frontpages/legacy/NewsroomRightRail', () => ({
  NewsroomRightRail: () => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>Legacy newsroom rail</Text>
  },
}))
jest.mock('#/features/frontpages/components/FrontpageRightRail', () => ({
  FrontpageRightRail: () => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>V2 frontpage rail</Text>
  },
}))
jest.mock('#/features/news/article/NewsArticleRightRail', () => ({}))
jest.mock('#/features/newsFeed/legacy/NewsFeedRightRail', () => ({}))
jest.mock('#/view/shell/desktop/ExperimentalColumn', () => ({
  ExperimentalColumn: () => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>Experimental column</Text>
  },
}))
jest.mock('#/features/experimentalWeb/config', () => ({
  get EXPERIMENTAL_WEB_ENABLED() {
    return mockExperimental
  },
}))
jest.mock('#/view/shell/desktop/Feeds', () => ({
  DesktopFeeds: () => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>Feeds</Text>
  },
}))
jest.mock('#/view/shell/desktop/Search', () => ({DesktopSearch: () => null}))
jest.mock('#/components/AppLanguageDropdown', () => ({}))
jest.mock('#/components/Button', () => ({
  ButtonText: ({children}: {children: React.ReactNode}) => children,
  ButtonIcon: () => null,
}))
jest.mock('#/components/Layout', () => ({
  CENTER_COLUMN_WIDTH: 600,
  useCenterColumnOffset: () => 0,
}))
jest.mock('#/components/Link', () => ({
  Link: ({children}: {children: React.ReactNode}) => children,
  InlineLinkText: ({children}: {children: React.ReactNode}) => children,
}))
jest.mock('#/components/Typography', () => ({
  Text: ({children}: {children: React.ReactNode}) => {
    const {Text} = require('react-native') as typeof import('react-native')
    return <Text>{children}</Text>
  },
}))

let mockNewsV2Enabled = false
let mockExperimental = false
let mockView: string | undefined

beforeEach(() => {
  mockNewsV2Enabled = false
  mockExperimental = false
  mockView = undefined
})

it('keeps the feeds in the right column of a standard build', () => {
  render(<DesktopRightNav routeName="Home" />)
  expect(screen.getByText('Feeds')).toBeTruthy()
  expect(screen.queryByText('Experimental column')).toBeNull()
})

it('shows the experimental column only in the experimental web build', () => {
  mockExperimental = true
  render(<DesktopRightNav routeName="Home" />)
  expect(screen.getByText('Experimental column')).toBeTruthy()
  expect(screen.queryByText('Feeds')).toBeNull()
})

it('keeps the original desktop newsroom rail in v1', () => {
  render(<DesktopRightNav routeName="Frontpage" />)
  expect(screen.getByText('Legacy newsroom rail')).toBeTruthy()
})

it('leaves the right column to the editorial spread only in v2', () => {
  mockNewsV2Enabled = true
  const {toJSON} = render(<DesktopRightNav routeName="Frontpage" />)
  expect(toJSON()).toBeNull()
})

it('keeps the v2 contextual rail on its separate conversation view', () => {
  mockNewsV2Enabled = true
  mockView = 'conversation'
  render(<DesktopRightNav routeName="Frontpage" />)
  expect(screen.getByText('V2 frontpage rail')).toBeTruthy()
})

it.each(['PostVideo', 'PostMoment'])(
  'leaves the right column to the moments panel on %s',
  routeName => {
    const {toJSON} = render(<DesktopRightNav routeName={routeName} />)
    expect(toJSON()).toBeNull()
  },
)
