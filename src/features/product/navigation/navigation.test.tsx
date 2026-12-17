import {Text} from 'react-native'
import {render} from '@testing-library/react-native'

import {type State} from '#/lib/routes/types'
import {
  CalendarOne_Filled_Corner0_Rounded,
  CalendarOne_Stroke2_Corner0_Rounded,
} from '#/components/icons/Calendar'
import {
  Clock_Filled_Corner0_Rounded,
  Clock_Stroke2_Corner0_Rounded,
} from '#/components/icons/Clock'
import {
  HomeOpen_Filled_Corner0_Rounded,
  HomeOpen_Stroke2_Corner0_Rounded,
} from '#/components/icons/Home'
import {
  Library_Filled_Corner0_Rounded,
  Library_Stroke2_Corner0_Rounded,
} from '#/components/icons/Library'
import {
  Newspaper_Filled_Corner2_Rounded,
  Newspaper_Stroke2_Corner2_Rounded,
} from '#/components/icons/Newspaper'
import {
  TvMinimalPlay_Filled_Corner0_Rounded,
  TvMinimalPlay_Stroke2_Corner0_Rounded,
} from '#/components/icons/TvMinimalPlay'
import {NAVIGATION_IDS} from '#/config/navigation'
import {getProduct} from '#/config/product'
import {getNavigationDestinations} from './destinations'
import {
  groupStartingAt,
  isNavigationActive,
  isSecondaryDestination,
  selectNavigation,
} from './model'
import {NavigationItems, NavigationSlot} from './NavigationItems'

jest.mock('#/alf', () => ({}))

const definitions = getNavigationDestinations({
  newsV2: true,
  account: {handle: 'alice.test', did: 'did:plc:alice'},
})
const navigation = getProduct('social').navigation
const signedIn = {
  hasSession: true,
  atmosphereEnabled: true,
  messagingEnabled: true,
}

function state(tab: string, route: string, params?: object): State {
  return {
    index: 0,
    routes: [{name: tab, state: {index: 0, routes: [{name: route, params}]}}],
  }
}

it('defines every allowed ID once with shared page metadata', () => {
  expect(Object.keys(definitions).sort()).toEqual([...NAVIGATION_IDS].sort())
  for (const [id, destination] of Object.entries(definitions)) {
    expect(destination.id).toBe(id)
    expect(destination.label.id).toBeTruthy()
    expect(destination.href).toMatch(/^\//)
  }
})

it('uses news icons for news destinations and preserves social Home icons', () => {
  const news = getNavigationDestinations({newsV2: true}, getProduct('news'))
  expect(news.home.icons).toEqual({
    inactive: CalendarOne_Stroke2_Corner0_Rounded,
    active: CalendarOne_Filled_Corner0_Rounded,
  })
  expect(news.stories.icons).toEqual({
    inactive: Newspaper_Stroke2_Corner2_Rounded,
    active: Newspaper_Filled_Corner2_Rounded,
  })
  expect(news.shorts.icons).toEqual({
    inactive: TvMinimalPlay_Stroke2_Corner0_Rounded,
    active: TvMinimalPlay_Filled_Corner0_Rounded,
  })
  expect(news.publisher.icons).toEqual({
    inactive: Library_Stroke2_Corner0_Rounded,
    active: Library_Filled_Corner0_Rounded,
  })
  expect(news.latest.icons).toEqual({
    inactive: Clock_Stroke2_Corner0_Rounded,
    active: Clock_Filled_Corner0_Rounded,
  })
  const social = getNavigationDestinations({newsV2: true}, getProduct('social'))
  expect(social.home.icons).toEqual({
    inactive: HomeOpen_Stroke2_Corner0_Rounded,
    active: HomeOpen_Filled_Corner0_Rounded,
  })
})
it('selects each surface in configured order and filters upstream-gated items', () => {
  const config = {
    ...navigation,
    sidebar: ['settings', 'atmosphere', 'news'] as const,
  }
  expect(
    selectNavigation(config, 'sidebar', definitions, signedIn).map(d => d.id),
  ).toEqual(['settings', 'atmosphere', 'news'])
  expect(
    selectNavigation(config, 'sidebar', definitions, {
      ...signedIn,
      atmosphereEnabled: false,
    }).map(d => d.id),
  ).toEqual(['settings', 'news'])
  expect(
    selectNavigation(config, 'bottomBar', definitions, signedIn).map(d => d.id),
  ).toEqual(navigation.bottomBar)
})

it.each(['sidebar', 'drawer', 'bottomBar', 'nativeBottomBar'] as const)(
  'cannot re-enable messaging by configuring the %s menu',
  surface => {
    const config = {...navigation, [surface]: ['chat', 'home'] as const}
    expect(
      selectNavigation(config, surface, definitions, {
        ...signedIn,
        messagingEnabled: false,
      }).map(d => d.id),
    ).toEqual(['home'])
  },
)

it.each(['sidebar', 'drawer', 'bottomBar', 'nativeBottomBar'] as const)(
  'cannot re-enable bookmarking by configuring the %s menu',
  surface => {
    const config = {...navigation, [surface]: ['saved', 'home'] as const}
    expect(
      selectNavigation(config, surface, definitions, {
        ...signedIn,
        bookmarkingEnabled: false,
      }).map(item => item.id),
    ).toEqual(['home'])
  },
)

it.each(['sidebar', 'drawer', 'bottomBar', 'nativeBottomBar'] as const)(
  'hides Settings from the news %s without restricting social menus',
  surface => {
    expect(
      selectNavigation(
        getProduct('news').navigation,
        surface,
        definitions,
        signedIn,
      ).map(d => d.id),
    ).not.toContain('settings')
    if (surface === 'sidebar' || surface === 'drawer') {
      expect(
        selectNavigation(navigation, surface, definitions, signedIn).map(
          d => d.id,
        ),
      ).toContain('settings')
    }
  },
)

it('opens the publisher directory while keeping publisher details in the same menu section', () => {
  expect(definitions.publisher.href).toBe('/publishers')
  expect(definitions.publisher.target).toEqual({
    name: 'PublisherDirectory',
    params: undefined,
  })
  expect(definitions.publisher.routes).toEqual([
    'PublisherDirectory',
    'PublicationsAll',
    'Publisher',
    'PublisherAbout',
    'PublisherArticles',
    'PublisherStories',
    'PublisherVideos',
    'PublisherPeople',
    'PublisherTopic',
  ])
})

it('shares bottom-bar defaults but allows a different native order', () => {
  expect(
    selectNavigation(navigation, 'nativeBottomBar', definitions, signedIn).map(
      d => d.id,
    ),
  ).toEqual(navigation.bottomBar)
  const config = {...navigation, nativeBottomBar: ['news', 'settings'] as const}
  expect(
    selectNavigation(config, 'nativeBottomBar', definitions, signedIn).map(
      d => d.id,
    ),
  ).toEqual(['news', 'settings'])
  expect(
    selectNavigation(config, 'bottomBar', definitions, signedIn).map(d => d.id),
  ).toEqual(navigation.bottomBar)
})

it('preserves signed-out navigation and never exposes account-only items', () => {
  expect(
    selectNavigation(navigation, 'drawer', definitions, {
      ...signedIn,
      hasSession: false,
    }).map(d => d.id),
  ).toEqual(['home', 'feeds', 'search'])
  expect(
    selectNavigation(
      {...navigation, signedOutSidebar: ['news', 'chat', 'home']},
      'sidebar',
      definitions,
      {...signedIn, hasSession: false},
    ).map(d => d.id),
  ).toEqual(['home'])
  expect(
    selectNavigation(navigation, 'bottomBar', definitions, {
      ...signedIn,
      hasSession: false,
    }),
  ).toEqual([])
})

it('renders configured order, omits hidden slots, and falls back for newly exposed pages', () => {
  const screen = render(
    <NavigationItems
      destinations={[definitions.news, definitions.profile, definitions.home]}
      renderItem={item => <Text>{`generic-${item.id}`}</Text>}>
      <NavigationSlot id="home">
        <Text>custom-home</Text>
      </NavigationSlot>
      <NavigationSlot id="chat">
        <Text>hidden-chat</Text>
      </NavigationSlot>
      <NavigationSlot id="profile">
        <Text>profile-avatar</Text>
      </NavigationSlot>
    </NavigationItems>,
  )
  expect(
    screen.UNSAFE_getAllByType(Text).map(node => node.props.children),
  ).toEqual(['generic-news', 'profile-avatar', 'custom-home'])
  expect(screen.queryByText('hidden-chat')).toBeNull()
})

it('keeps native parent-tab selection on nested screens and isolates common sections', () => {
  const destinations = [definitions.home, definitions.news, definitions.profile]
  const options = {native: true, handle: 'alice.test', destinations}
  expect(
    isNavigationActive(
      definitions.home,
      state('HomeTab', 'PostThread'),
      options,
    ),
  ).toBe(true)
  expect(
    isNavigationActive(
      definitions.news,
      state('HomeTab', 'Frontpage'),
      options,
    ),
  ).toBe(true)
  expect(
    isNavigationActive(
      definitions.home,
      state('HomeTab', 'Frontpage'),
      options,
    ),
  ).toBe(false)
  expect(
    isNavigationActive(
      definitions.feeds,
      state('FeedsTab', 'PostThread'),
      options,
    ),
  ).toBe(true)
})

it('matches related web routes and only highlights the current account profile', () => {
  const options = {
    native: false,
    handle: 'alice.test',
    destinations: Object.values(definitions),
  }
  expect(
    isNavigationActive(definitions.news, state('Flat', 'NewsArticle'), options),
  ).toBe(true)
  expect(
    isNavigationActive(definitions.home, state('Flat', 'NewsArticle'), options),
  ).toBe(false)
  expect(
    isNavigationActive(
      definitions.profile,
      state('Flat', 'Profile', {name: 'bob.test'}),
      options,
    ),
  ).toBe(false)
  expect(
    isNavigationActive(
      definitions.profile,
      state('Flat', 'Profile', {name: 'alice.test'}),
      options,
    ),
  ).toBe(true)
})

it('resolves news v1/v2 and the signed-in profile without changing route registration', () => {
  expect(definitions.news.target).toEqual({
    name: 'NewsExplore',
    params: undefined,
  })
  expect(definitions.profile.href).toBe('/profile/alice.test')
  expect(getNavigationDestinations({newsV2: false}).news.href).toBe('/news')
})

describe('news navigation (#5)', () => {
  const news = getProduct('news')
  const newsDestinations = getNavigationDestinations(
    {newsV2: false, account: {handle: 'alice.test', did: 'did:plc:alice'}},
    news,
  )
  const ids = (
    hasSession: boolean,
    surface: 'sidebar' | 'drawer' | 'bottomBar',
  ) =>
    selectNavigation(news.navigation, surface, newsDestinations, {
      hasSession,
      atmosphereEnabled: false,
      messagingEnabled: false,
    }).map(destination => destination.id)

  it.each(['sidebar', 'drawer'] as const)(
    'puts only the five slots in the signed-in %s',
    surface => {
      /*
       * Saved lives on You, so it has no place of its own (EUR-765).
       * Following and Latest are tabs of News, so neither has one either.
       */
      expect(ids(true, surface)).toEqual([
        'home',
        'stories',
        'shorts',
        'publisher',
        'profile',
      ])
      expect(news.navigation.groups).toBeUndefined()
    },
  )

  it('shows signed-out readers only public destinations', () => {
    expect(ids(false, 'sidebar')).toEqual(['home', 'shorts'])
    expect(ids(false, 'drawer')).toEqual(['home', 'shorts'])
  })

  it('puts Today, Stories, Watch, Publications and You in the bottom bar', () => {
    expect(ids(true, 'bottomBar')).toEqual([
      'home',
      'stories',
      'shorts',
      'publisher',
      'profile',
    ])
  })

  it('names the news destinations for readers', () => {
    expect(newsDestinations.home.label.message).toBe('Today')
    expect(newsDestinations.stories.label.message).toBe('News')
    expect(newsDestinations.publisher.label.message).toBe('Publications')
    expect(newsDestinations.publisher.href).toBe('/publications')
    expect(newsDestinations.profile.label.message).toBe('You')
    expect(newsDestinations.profile.href).toBe('/you')
    expect(newsDestinations.shorts.label.message).toBe('Videos')
    expect(newsDestinations.shorts).toMatchObject({
      href: '/watch',
      target: {name: 'Watch'},
    })
    expect(newsDestinations.shorts.routes).toEqual(
      expect.arrayContaining(['Watch', 'WatchShelf', 'WatchVideo', 'Shorts']),
    )
    expect(newsDestinations.latest.label.message).toBe('Latest')
    expect(newsDestinations.stories).toMatchObject({
      href: '/news',
      target: {name: 'Stories'},
    })
    expect(newsDestinations.stories.routes).toEqual(
      expect.arrayContaining(['Stories', 'NewsLocal', 'Following']),
    )
    expect(newsDestinations.following).toMatchObject({
      href: '/news/following',
    })
    expect(newsDestinations.latest).toMatchObject({href: '/latest'})
    expect(newsDestinations.following.public).toBeFalsy()
    expect(newsDestinations.stories.public).toBeFalsy()
    expect(newsDestinations.latest.public).toBe(true)
  })

  it('keeps the social product labels', () => {
    expect(definitions.home.label.message).toBe('Home')
    expect(definitions.shorts.label.message).toBe('Shorts')
    expect(definitions.profile.label.message).toBe('Profile')
    expect(definitions.publisher.label.message).toBe('Publisher')
    expect(definitions.latest.label.message).toBe('News')
  })
})

describe('navigation groups', () => {
  const news = getProduct('news')
  const newsDestinations = getNavigationDestinations({newsV2: false}, news)
  /* No product groups its menu now, so this one stands in. */
  const grouped = {
    ...news.navigation,
    sidebar: [...news.navigation.sidebar, 'latest'],
    groups: {latest: 'secondary'},
  } satisfies typeof news.navigation
  const sidebar = selectNavigation(grouped, 'sidebar', newsDestinations, {
    hasSession: true,
    atmosphereEnabled: false,
    messagingEnabled: false,
  })

  it('starts a group where the configured group changes', () => {
    expect(
      sidebar.map((_, index) => groupStartingAt(sidebar, index, grouped)),
    ).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      'secondary',
      undefined,
    ])
  })

  it('marks only Latest as secondary', () => {
    expect(
      sidebar
        .filter(item => isSecondaryDestination(item, grouped))
        .map(item => item.id),
    ).toEqual(['latest'])
  })

  it('has no groups for the social product', () => {
    const social = getProduct('social')
    const items = selectNavigation(
      social.navigation,
      'sidebar',
      definitions,
      signedIn,
    )
    expect(
      items.map((_, index) => groupStartingAt(items, index, social.navigation)),
    ).toEqual(items.map(() => undefined))
  })

  it('renders content before an item when asked', () => {
    const screen = render(
      <NavigationItems
        destinations={sidebar}
        renderBefore={(destination, index) =>
          index === 5 ? <Text>{`before ${destination.id}`}</Text> : null
        }
        renderItem={destination => <Text>{destination.id}</Text>}
      />,
    )
    expect(screen.getByText('before latest')).toBeTruthy()
  })
})
