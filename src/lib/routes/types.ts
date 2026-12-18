import {
  type NavigationState,
  type NavigatorScreenParams,
  type PartialState,
} from '@react-navigation/native'

import {type SearchFilters} from '#/screens/Search/searchParams'
import {type VideoFeedSourceContext} from '#/screens/VideoFeed/types'

export type {NativeStackScreenProps} from '@react-navigation/native-stack'
export type {
  NavigationProp,
  RootNavigationProp,
  RootNavigatorParams,
} from '#/lib/routes/navigation'

/**
 * The advanced-search filter params are owned by searchParams.ts (the param
 * model, serialization, and helpers all live there). Re-export the type so the
 * route params stay in sync with it automatically rather than being a second
 * hand-maintained copy.
 */
export type SearchFilterParams = SearchFilters

export type SearchParams = {
  q?: string
  tab?: 'user' | 'profile' | 'feed' | 'latest'
} & SearchFilterParams

export type ModerationInboxTab = 'reports' | 'account'

export type CommonNavigatorParams = {
  NotFound: undefined
  Atmosphere: undefined
  Lists: undefined
  NewsFeed: undefined
  NewsSettings: undefined
  /** The first run: questions that set up Today. */
  TodaySetup: undefined
  /**
   * Edit News Preferences: the same questions as the first run, and the
   * reader's moderation in Mu Social.
   */
  NewsPreferences: undefined
  /** Dev-only onboarding prototype (`src/features/newsOnboarding`). */
  NewsWelcome: {persona?: 'new' | 'social'} | undefined
  NewsWelcomeHome: undefined
  Frontpage: {name?: string; view?: 'conversation'}
  PublisherDirectory: undefined
  /** Every publication, filtered by the params, which are all optional. */
  PublicationsAll:
    {kind?: string; country?: string; language?: string; q?: string} | undefined
  /**
   * The reader's own page in Mu News: not a profile, only theirs. On its
   * Following tab; YouSaved and YouRecent are its other two tabs.
   */
  You: undefined
  YouSaved: undefined
  YouRecent: undefined
  Following: undefined
  /** The News page's Local tab: the latest from the reader's places. */
  NewsLocal: undefined
  LatestNews: undefined
  Stories: undefined
  /** One Stories group as a full list: `biggest`, `discussed` or a theme slug. */
  StoriesGroup: {group: string}
  Story: {key: string}
  /** `url`: the article's address. */
  Article: {url: string}
  /** Dev-only design preview of the Stories components. */
  StoriesPreview: undefined
  SectionsPreview: undefined
  NewsComponentsPreview: undefined
  Publisher: {publisher: string}
  /** A publication's sub-pages (EUR-857); `publisher` is its slug or DID. */
  PublisherAbout: {publisher: string}
  PublisherArticles: {publisher: string}
  PublisherStories: {publisher: string}
  PublisherVideos: {publisher: string}
  PublisherPeople: {publisher: string}
  /** `topic`: a theme slug. */
  PublisherTopic: {publisher: string; topic: string}
  Shorts:
    | {
        initialPostUri?: string
        /**
         * News: play the shorts of the Watch shelf the short was opened from
         * (`shelf`) or of its See all page (`all`), then an end card.
         */
        shelf?: 'shelf' | 'all'
      }
    | undefined
  Watch: undefined
  /** A Watch shelf's See all page. */
  WatchShelf: {shelf: string}
  /** A video's page on Watch: the post's author and record key. */
  WatchVideo: {name: string; rkey: string}
  NewsExplore: undefined
  NewsOutlets: undefined
  OutletDirectory: undefined
  NewsArticle: {
    url: string
    title?: string
    image?: string
    description?: string
    publishedAt?: string
    outletName?: string
    outletDid?: string
    /** The outlet's slug at the news aggregator: its frontpage. */
    outletSlug?: string
    /** The story the article was opened from, for its other coverage. */
    storyId?: string
    storySource?: 'rss' | 'dutch'
    /** How the story was read, to read its coverage the same way. */
    storyView?: string
  }
  Moderation: undefined
  ModerationInbox: {tab?: ModerationInboxTab}
  ModerationInboxSettings: undefined
  ModerationInboxReportDetails: {moderationService: string; id: string}
  ModerationInboxNoticeDetails: {moderationService: string; subject: string}
  ModerationModlists: undefined
  ModerationMutedAccounts: undefined
  ModerationBlockedAccounts: undefined
  ModerationInteractionSettings: undefined
  ModerationVerificationSettings: undefined
  Settings: undefined
  Profile: {name: string; hideBackButton?: boolean; tab?: string}
  ProfileFollowers: {name: string}
  ProfileFollows: {name: string}
  ProfileKnownFollowers: {name: string}
  ProfileSearch: {name: string} & SearchParams
  ProfileList: {name: string; rkey: string}
  PostThread: {name: string; rkey: string; view?: 'reader'}
  PostLikedBy: {name: string; rkey: string}
  PostRepostedBy: {name: string; rkey: string}
  PostQuotes: {name: string; rkey: string}
  CustomFeed: {
    name: string
    rkey: string
    feedCacheKey?: 'discover' | 'explore' | undefined
  }
  CustomFeedLikedBy: {name: string; rkey: string}
  ProfileLabelerLikedBy: {name: string}
  Debug: undefined
  DebugMod: undefined
  SharedPreferencesTester: undefined
  Log: undefined
  Support: undefined
  PrivacyPolicy: undefined
  TermsOfService: undefined
  CommunityGuidelines: undefined
  CopyrightPolicy: undefined
  LanguageSettings: undefined
  AppPasswords: undefined
  SavedFeeds: undefined
  PreferencesFollowingFeed: undefined
  PreferencesThreads: undefined
  PreferencesExternalEmbeds: undefined
  AccessibilitySettings: undefined
  AppearanceSettings: undefined
  NetworkServicesSettings: undefined
  ContentServiceSettings: undefined
  AppViewTransferSettings: undefined
  PetCompanionSettings: undefined
  DecorationsSettings: undefined
  AccountSettings: undefined
  AutomationLabelSettings: undefined
  PrivacyAndSecuritySettings: undefined
  ActivityPrivacySettings: undefined
  ContentAndMediaSettings: undefined
  NotificationSettings: undefined
  ActivityNotificationSettings: undefined
  InterestsSettings: undefined
  AboutSettings: undefined
  AppIconSettings: undefined
  FindContactsSettings: undefined
  InviteScanner: undefined
  Search: SearchParams
  Hashtag: {tag: string; author?: string}
  Topic: {topic: string}
  MessagesConversation: {conversation: string; embed?: string; accept?: true}
  MessagesConversationSettings: {conversation: string}
  MessagesJoinRequests: {conversation: string}
  MessagesSettings: undefined
  MessagesInbox: undefined
  NotificationsActivityList: {posts: string}
  LegacyNotificationSettings: undefined
  Feeds: undefined
  Start: {name: string; rkey: string}
  StarterPack: {name: string; rkey: string; new?: boolean; view?: 'posts'}
  StarterPackShort: {code: string}
  StarterPackWizard: {
    fromDialog?: boolean
    targetDid?: string
    onSuccess?: () => void
  }
  StarterPackEdit: {rkey?: string}
  VideoFeed: VideoFeedSourceContext
  Bookmarks: undefined
  FindContactsFlow: undefined
}

export type BottomTabNavigatorParams = {
  HomeTab: NavigatorScreenParams<HomeTabNavigatorParams> | undefined
  SearchTab: NavigatorScreenParams<SearchTabNavigatorParams> | undefined
  NotificationsTab:
    NavigatorScreenParams<NotificationsTabNavigatorParams> | undefined
  MyProfileTab: NavigatorScreenParams<MyProfileTabNavigatorParams> | undefined
  MessagesTab: NavigatorScreenParams<MessagesTabNavigatorParams> | undefined
  AtmosphereTab: NavigatorScreenParams<CommonNavigatorParams> | undefined
  FeedsTab: NavigatorScreenParams<CommonNavigatorParams> | undefined
  ListsTab: NavigatorScreenParams<CommonNavigatorParams> | undefined
  BookmarksTab: NavigatorScreenParams<CommonNavigatorParams> | undefined
  SettingsTab: NavigatorScreenParams<CommonNavigatorParams> | undefined
}

export type HomeTabNavigatorParams = CommonNavigatorParams & {
  Home: undefined
}

export type SearchTabNavigatorParams = CommonNavigatorParams & {
  Search: SearchParams
}

export type NotificationsTabNavigatorParams = CommonNavigatorParams & {
  Notifications: undefined
}

export type MyProfileTabNavigatorParams = CommonNavigatorParams & {
  MyProfile: {name: 'me'; hideBackButton: true}
}

export type MessagesTabNavigatorParams = CommonNavigatorParams & {
  Messages:
    | {
        pushToConversation?: string
        pushToNewGroupChat?: boolean
        animation?: 'push' | 'pop'
      }
    | undefined
}

export type FlatNavigatorParams = CommonNavigatorParams & {
  Home: undefined
  Search: SearchParams
  Feeds: undefined
  Notifications: undefined
  Messages: MessagesTabNavigatorParams['Messages']
}

/** A checked leaf destination for navigation from outside a screen stack. */
export type CommonNavigationDestination = {
  [Name in keyof CommonNavigatorParams]: {
    name: Name
    params: CommonNavigatorParams[Name]
  }
}[keyof CommonNavigatorParams]

export type State =
  NavigationState | Omit<PartialState<NavigationState>, 'stale'>

export type RouteParams = Record<string, string>
export type MatchResult = {params: RouteParams}
export type Route = {
  match: (path: string) => MatchResult | undefined
  build: (params?: Record<string, unknown>) => string
}
