import {type MessageDescriptor} from '@lingui/core'
import {msg} from '@lingui/core/macro'

import {makeProfileLink} from '#/lib/routes/links'
import {type SidebarTab} from '#/lib/routes/tab-to-nav-item'
import {
  type CommonNavigationDestination,
  type FlatNavigatorParams,
} from '#/lib/routes/types'
import {type SessionAccount} from '#/state/session'
import {
  Bell_Filled_Corner0_Rounded as BellFilled,
  Bell_Stroke2_Corner0_Rounded as Bell,
} from '#/components/icons/Bell'
import {
  Bookmark_Filled_Corner0_Rounded as BookmarkFilled,
  Bookmark_Stroke2_Corner0_Rounded as Bookmark,
} from '#/components/icons/Bookmark'
import {
  BulletList_Filled_Corner0_Rounded as ListFilled,
  BulletList_Stroke2_Corner0_Rounded as List,
} from '#/components/icons/BulletList'
import {
  CalendarOne_Filled_Corner0_Rounded as TodayFilled,
  CalendarOne_Stroke2_Corner0_Rounded as Today,
} from '#/components/icons/Calendar'
import {
  Clock_Filled_Corner0_Rounded as LatestFilled,
  Clock_Stroke2_Corner0_Rounded as Latest,
} from '#/components/icons/Clock'
import {type Props as IconProps} from '#/components/icons/common'
import {Earth_Stroke2_Corner0_Rounded as Earth} from '#/components/icons/Earth'
import {
  Hashtag_Filled_Corner0_Rounded as HashtagFilled,
  Hashtag_Stroke2_Corner0_Rounded as Hashtag,
} from '#/components/icons/Hashtag'
import {
  HomeOpen_Filled_Corner0_Rounded as HomeFilled,
  HomeOpen_Stroke2_Corner0_Rounded as Home,
} from '#/components/icons/Home'
import {
  Library_Filled_Corner0_Rounded as PublicationsFilled,
  Library_Stroke2_Corner0_Rounded as Publications,
} from '#/components/icons/Library'
import {
  MagnifyingGlass_Filled_Stroke2_Corner0_Rounded as SearchFilled,
  MagnifyingGlass_Stroke2_Corner0_Rounded as Search,
} from '#/components/icons/MagnifyingGlass'
import {
  Message_Stroke2_Corner0_Rounded as Message,
  Message_Stroke2_Corner0_Rounded_Filled as MessageFilled,
} from '#/components/icons/Message'
import {
  Newspaper_Filled_Corner2_Rounded as NewsFilled,
  Newspaper_Stroke2_Corner2_Rounded as News,
} from '#/components/icons/Newspaper'
import {PersonCheck_Stroke2_Corner0_Rounded as Following} from '#/components/icons/Person'
import {
  SettingsGear2_Filled_Corner0_Rounded as SettingsFilled,
  SettingsGear2_Stroke2_Corner0_Rounded as Settings,
} from '#/components/icons/Settings'
import {
  TvMinimalPlay_Filled_Corner0_Rounded as VideosFilled,
  TvMinimalPlay_Stroke2_Corner0_Rounded as Videos,
} from '#/components/icons/TvMinimalPlay'
import {
  UserCircle_Filled_Corner0_Rounded as ProfileFilled,
  UserCircle_Stroke2_Corner0_Rounded as Profile,
} from '#/components/icons/UserCircle'
import {
  VideoClip_Filled_Corner0_Rounded as VideoFilled,
  VideoClip_Stroke2_Corner0_Rounded as Video,
} from '#/components/icons/VideoClip'
import {type Events} from '#/analytics/metrics/types'
import {type NavigationId} from '#/config/navigation'
import {PRODUCT, type ProductConfig} from '#/config/product'

export type NavigationDestination = {
  id: NavigationId
  label: MessageDescriptor
  /** Preserve the shorter Search label in the bottom bar. */
  bottomLabel?: MessageDescriptor
  href: string
  routes: readonly (keyof FlatNavigatorParams | 'MyProfile')[]
  icons: {
    inactive: React.ComponentType<IconProps>
    active: React.ComponentType<IconProps>
  }
  metricItem: Events['nav:click']['item']
  public?: boolean
  feature?: 'atmosphere'
  capability?: 'messaging' | 'bookmarking'
} & (
  | {tab: SidebarTab; target?: never}
  | {tab?: never; target: CommonNavigationDestination}
)

/** Add page metadata here, not in each shell. Route registration stays explicit. */
export function getNavigationDestinations(
  {
    account,
    newsV2,
  }: {
    account?: Pick<SessionAccount, 'handle' | 'did'>
    newsV2: boolean
  },
  product: ProductConfig = PRODUCT,
): Record<NavigationId, NavigationDestination> {
  return {
    home: {
      id: 'home',
      label:
        product.id === 'news'
          ? msg({message: 'Today', context: 'news app navigation'})
          : msg`Home`,
      href: '/',
      routes: ['Home'],
      icons:
        product.id === 'news'
          ? {inactive: Today, active: TodayFilled}
          : {inactive: Home, active: HomeFilled},
      metricItem: 'home',
      tab: 'Home',
      public: true,
    },
    stories: {
      id: 'stories',
      label: msg({
        message: 'News',
        context: 'news app navigation: the big news stories',
      }),
      href: '/news',
      /* The News page and its tabs: Top stories, Local and Following. */
      routes: ['Stories', 'StoriesGroup', 'NewsFeed', 'NewsLocal', 'Following'],
      icons: {inactive: News, active: NewsFilled},
      metricItem: 'stories',
      target: {name: 'Stories', params: undefined},
    },
    following: {
      id: 'following',
      label: msg`Following`,
      href: product.id === 'news' ? '/news/following' : '/following',
      routes: ['Following'],
      icons: {inactive: Following, active: Following},
      metricItem: 'following',
      target: {name: 'Following', params: undefined},
    },
    latest: {
      id: 'latest',
      label:
        product.id === 'news'
          ? msg({
              message: 'Latest',
              context: 'news app navigation: all news, latest first',
            })
          : msg({message: 'News', context: 'all news stories, latest first'}),
      href: '/latest',
      routes: ['LatestNews'],
      /* News is the big stories in the news app, so Latest has its own icon. */
      icons:
        product.id === 'news'
          ? {inactive: Latest, active: LatestFilled}
          : {inactive: News, active: NewsFilled},
      metricItem: 'latest',
      public: true,
      target: {name: 'LatestNews', params: undefined},
    },
    news: {
      id: 'news',
      label: msg`News`,
      href: newsV2 ? '/news/explore' : '/news',
      routes: newsV2
        ? [
            'NewsExplore',
            'NewsFeed',
            'NewsSettings',
            'NewsOutlets',
            'OutletDirectory',
            'Frontpage',
            'NewsArticle',
          ]
        : ['NewsFeed'],
      icons: {inactive: News, active: NewsFilled},
      metricItem: 'news',
      target: {name: newsV2 ? 'NewsExplore' : 'NewsFeed', params: undefined},
    },
    publisher: {
      id: 'publisher',
      label:
        product.id === 'news'
          ? msg({message: 'Publications', context: 'news app navigation'})
          : msg`Publisher`,
      href: product.id === 'news' ? '/publications' : '/publishers',
      routes: [
        'PublisherDirectory',
        'PublicationsAll',
        'Publisher',
        'PublisherAbout',
        'PublisherArticles',
        'PublisherStories',
        'PublisherVideos',
        'PublisherPeople',
        'PublisherTopic',
      ],
      icons:
        product.id === 'news'
          ? {inactive: Publications, active: PublicationsFilled}
          : {inactive: News, active: NewsFilled},
      metricItem: 'publisher',
      public: true,
      target: {name: 'PublisherDirectory', params: undefined},
    },
    /*
     * The news app's Videos: a video front page, with the shorts player and
     * video pages under it. The social app keeps Shorts.
     */
    shorts:
      product.id === 'news'
        ? {
            id: 'shorts',
            label: msg({
              message: 'Videos',
              context: 'news app navigation: videos',
            }),
            href: '/watch',
            routes: ['Watch', 'WatchShelf', 'WatchVideo', 'Shorts'],
            icons: {inactive: Videos, active: VideosFilled},
            metricItem: 'shorts',
            public: true,
            target: {name: 'Watch', params: undefined},
          }
        : {
            id: 'shorts',
            label: msg`Shorts`,
            href: '/shorts',
            routes: ['Shorts'],
            icons: {inactive: Video, active: VideoFilled},
            metricItem: 'shorts',
            public: true,
            target: {name: 'Shorts', params: undefined},
          },
    search: {
      id: 'search',
      label: msg`Explore`,
      bottomLabel: msg`Search`,
      href: '/search',
      routes: ['Search'],
      icons: {inactive: Search, active: SearchFilled},
      metricItem: 'search',
      tab: 'Search',
      public: true,
    },
    notifications: {
      id: 'notifications',
      label: msg`Notifications`,
      href: '/notifications',
      routes: ['Notifications'],
      icons: {inactive: Bell, active: BellFilled},
      metricItem: 'notifications',
      tab: 'Notifications',
    },
    atmosphere: {
      id: 'atmosphere',
      label: msg`Atmosphere`,
      href: '/atmosphere',
      routes: ['Atmosphere'],
      icons: {inactive: Earth, active: Earth},
      metricItem: 'atmosphere',
      tab: 'Atmosphere',
      feature: 'atmosphere',
    },
    chat: {
      id: 'chat',
      label: msg`Chat`,
      href: '/messages',
      routes: ['Messages'],
      icons: {inactive: Message, active: MessageFilled},
      metricItem: 'chat',
      tab: 'Messages',
      capability: 'messaging',
    },
    feeds: {
      id: 'feeds',
      label: msg`Feeds`,
      href: '/feeds',
      routes: ['Feeds'],
      icons: {inactive: Hashtag, active: HashtagFilled},
      metricItem: 'feeds',
      tab: 'Feeds',
      public: true,
    },
    lists: {
      id: 'lists',
      label: msg`Lists`,
      href: '/lists',
      routes: ['Lists'],
      icons: {inactive: List, active: ListFilled},
      metricItem: 'lists',
      tab: 'Lists',
    },
    saved: {
      id: 'saved',
      label: msg({message: 'Saved', context: 'link to bookmarks screen'}),
      href: '/saved',
      routes: ['Bookmarks'],
      capability: 'bookmarking',
      icons: {inactive: Bookmark, active: BookmarkFilled},
      metricItem: 'saved',
      tab: 'Bookmarks',
    },
    profile: {
      id: 'profile',
      label:
        product.id === 'news'
          ? msg({
              message: 'You',
              context: "news app navigation: the reader's own profile",
            })
          : msg`Profile`,
      /* Mu News has the reader's own page in place of their profile. */
      href:
        product.id === 'news'
          ? '/you'
          : account
            ? makeProfileLink(account)
            : '/profile/me',
      routes:
        product.id === 'news'
          ? ['You', 'YouSaved', 'YouRecent', 'NewsPreferences', 'MyProfile']
          : ['Profile', 'MyProfile'],
      icons: {inactive: Profile, active: ProfileFilled},
      metricItem: 'profile',
      tab: 'MyProfile',
    },
    settings: {
      id: 'settings',
      label: msg`Settings`,
      href: '/settings',
      routes: ['Settings'],
      icons: {inactive: Settings, active: SettingsFilled},
      metricItem: 'settings',
      tab: 'Settings',
    },
  }
}
