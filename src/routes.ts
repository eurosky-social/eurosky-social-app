import {Router} from '#/lib/routes/router'
import {type FlatNavigatorParams} from './lib/routes/types'

type AllNavigatableRoutes = Omit<
  FlatNavigatorParams,
  'NotFound' | 'SharedPreferencesTester'
>

export const router = new Router<AllNavigatableRoutes>({
  Home: ['/', '/download'],
  Search: '/search',
  Atmosphere: '/atmosphere',
  Feeds: '/feeds',
  Notifications: '/notifications',
  NotificationsActivityList: '/notifications/activity',
  LegacyNotificationSettings: '/notifications/settings',
  Settings: '/settings',
  Lists: '/lists',
  NewsFeed: '/news',
  NewsSettings: '/news/settings',
  TodaySetup: '/setup',
  /* `/settings/today` was its address before, kept so old links still open. */
  NewsPreferences: ['/preferences', '/settings/today'],
  NewsWelcome: '/news/welcome',
  NewsWelcomeHome: '/news/welcome/home',
  /*
   * The `/newsroom` paths are the news hub's old addresses, kept so shared
   * links still open. The old explore and article paths are matched before
   * the frontpage route, whose `:name` would otherwise swallow them.
   */
  NewsExplore: ['/news/explore', '/newsroom/explore'],
  NewsArticle: ['/news/article', '/newsroom/article'],
  NewsOutlets: '/news/outlets',
  OutletDirectory: ['/outlets', '/newsrooms'],
  Frontpage: ['/frontpage/:name', '/frontpage', '/newsroom/:name', '/newsroom'],
  PublisherDirectory: ['/publications', '/publishers', '/publisher'],
  PublicationsAll: '/publications/all',
  /*
   * You's tabs. `/you/publications` was the page of every publication the
   * reader follows, now the Following tab, kept so old links still open.
   */
  You: ['/you', '/you/publications'],
  YouSaved: '/you/saved',
  YouRecent: '/you/recent',
  /*
   * The News page's tabs. `/stories` and `/following` were their own pages
   * before, and are kept so shared links still open.
   */
  Following: ['/news/following', '/following'],
  NewsLocal: '/news/local',
  LatestNews: '/latest',
  Stories: ['/news/stories', '/stories'],
  StoriesGroup: '/stories/more/:group',
  Story: '/stories/:key',
  Article: '/article',
  StoriesPreview: '/dev/stories-preview',
  SectionsPreview: '/dev/sections-preview',
  NewsComponentsPreview: '/dev/news-components',
  Publisher: '/publisher/:publisher',
  PublisherAbout: '/publisher/:publisher/about',
  PublisherArticles: '/publisher/:publisher/articles',
  PublisherStories: '/publisher/:publisher/stories',
  PublisherVideos: '/publisher/:publisher/videos',
  PublisherPeople: '/publisher/:publisher/people',
  PublisherTopic: '/publisher/:publisher/topic/:topic',
  Shorts: '/shorts',
  Watch: '/watch',
  WatchVideo: '/watch/video/:name/:rkey',
  WatchShelf: '/watch/:shelf',
  // moderation
  Moderation: '/moderation',
  ModerationInbox: '/moderation/inbox',
  ModerationInboxSettings: '/moderation/inbox/settings',
  ModerationInboxReportDetails:
    '/moderation/inbox/report/:moderationService/:id',
  ModerationInboxNoticeDetails: '/moderation/inbox/notice/details',
  ModerationModlists: '/moderation/modlists',
  ModerationMutedAccounts: '/moderation/muted-accounts',
  ModerationBlockedAccounts: '/moderation/blocked-accounts',
  ModerationInteractionSettings: '/moderation/interaction-settings',
  ModerationVerificationSettings: '/moderation/verification-settings',
  // profiles, threads, lists
  Profile: ['/profile/:name', '/profile/:name/rss'],
  ProfileFollowers: '/profile/:name/followers',
  ProfileFollows: '/profile/:name/follows',
  ProfileKnownFollowers: '/profile/:name/known-followers',
  ProfileSearch: '/profile/:name/search',
  ProfileList: '/profile/:name/lists/:rkey',
  PostThread: '/profile/:name/post/:rkey',
  PostLikedBy: '/profile/:name/post/:rkey/liked-by',
  PostRepostedBy: '/profile/:name/post/:rkey/reposted-by',
  PostQuotes: '/profile/:name/post/:rkey/quotes',
  CustomFeed: '/profile/:name/feed/:rkey',
  CustomFeedLikedBy: '/profile/:name/feed/:rkey/liked-by',
  ProfileLabelerLikedBy: '/profile/:name/labeler/liked-by',
  // debug
  Debug: '/sys/debug',
  DebugMod: '/sys/debug-mod',
  Log: '/sys/log',
  // invite friends
  InviteScanner: '/invite/scan',
  // settings
  LanguageSettings: '/settings/language',
  AppPasswords: '/settings/app-passwords',
  PreferencesFollowingFeed: '/settings/following-feed',
  PreferencesThreads: '/settings/threads',
  PreferencesExternalEmbeds: '/settings/external-embeds',
  AccessibilitySettings: '/settings/accessibility',
  AppearanceSettings: '/settings/appearance',
  NetworkServicesSettings: '/settings/network-services',
  ContentServiceSettings: '/settings/network-services/content-service',
  AppViewTransferSettings: '/settings/network-services/transfer-app-data',
  PetCompanionSettings: '/settings/pet-companion',
  DecorationsSettings: '/settings/decorations',
  SavedFeeds: '/settings/saved-feeds',
  AccountSettings: '/settings/account',
  AutomationLabelSettings: '/settings/automation-label',
  PrivacyAndSecuritySettings: '/settings/privacy-and-security',
  ActivityPrivacySettings: '/settings/privacy-and-security/activity',
  ContentAndMediaSettings: '/settings/content-and-media',
  InterestsSettings: '/settings/interests',
  AboutSettings: '/settings/about',
  AppIconSettings: '/settings/app-icon',
  NotificationSettings: '/settings/notifications',
  ActivityNotificationSettings: '/settings/notifications/activity',
  FindContactsSettings: '/settings/find-contacts',
  // support
  Support: '/support',
  PrivacyPolicy: '/support/privacy',
  TermsOfService: '/support/tos',
  CommunityGuidelines: '/support/community-guidelines',
  CopyrightPolicy: '/support/copyright',
  // hashtags
  Hashtag: '/hashtag/:tag',
  Topic: '/topic/:topic',
  // DMs
  Messages: '/messages',
  MessagesSettings: '/messages/settings',
  MessagesInbox: '/messages/inbox',
  MessagesConversation: '/messages/:conversation',
  MessagesConversationSettings: '/messages/:conversation/settings',
  MessagesJoinRequests: '/messages/:conversation/requests',
  // Starter Packs
  Start: '/start/:name/:rkey',
  StarterPackEdit: '/starter-pack/edit/:rkey',
  StarterPack: '/starter-pack/:name/:rkey',
  StarterPackShort: '/starter-pack-short/:code',
  StarterPackWizard: '/starter-pack/create',
  VideoFeed: '/video-feed',
  Bookmarks: '/saved',
  FindContactsFlow: '/find-contacts',
})
