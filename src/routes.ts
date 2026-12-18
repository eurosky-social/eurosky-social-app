import {Router} from '#/lib/routes/router'
import {
  JOURNEYS_ENABLED,
  WEATHER_ENABLED,
} from '#/features/embeddedMinis/config'
import {NEWS_V2_ENABLED} from '#/features/newsFeed/config'
import {type FlatNavigatorParams} from './lib/routes/types'

type AllNavigatableRoutes = Omit<
  FlatNavigatorParams,
  'NotFound' | 'SharedPreferencesTester'
>

export const router = new Router<AllNavigatableRoutes>({
  Home: ['/', '/download'],
  Search: '/search',
  Atmosphere: '/atmosphere',
  AtmosphereActivityList: '/atmosphere/activity',
  Feeds: '/feeds',
  Notifications: '/notifications',
  NotificationsActivityList: '/notifications/activity',
  LegacyNotificationSettings: '/notifications/settings',
  Settings: '/settings',
  Lists: '/lists',
  Apps: '/apps',
  /*
   * EUROSKY: experimental web only (features/embeddedMinis). Without the
   * switch the path is left to the routes after it, as in any other build.
   */
  Journeys: JOURNEYS_ENABLED ? '/journeys' : [],
  Weather: WEATHER_ENABLED ? '/weather' : [],
  NewsFeed: '/news',
  NewsSettings: '/news/settings',
  /*
   * The `/newsroom` paths are the news hub's old addresses, kept so shared
   * links still open. The old explore and article paths are matched before
   * the frontpage route, whose `:name` would otherwise swallow them.
   */
  NewsExplore: ['/news/explore', '/newsroom/explore'],
  NewsArticle: ['/news/article', '/newsroom/article'],
  NewsOutlets: '/news/outlets',
  Supplements: '/news/supplements',
  SupplementNew: '/news/supplements/new',
  Supplement: '/news/supplements/:name/:rkey',
  /*
   * On news v2 a frontpage needs a name, so the bare paths open the directory.
   * Matching them to `Frontpage` would rewrite the URL to the literal
   * `/frontpage/undefined`. The legacy screen picks a default publisher instead.
   */
  OutletDirectory: NEWS_V2_ENABLED
    ? ['/outlets', '/newsrooms', '/frontpage', '/newsroom']
    : ['/outlets', '/newsrooms'],
  Frontpage: NEWS_V2_ENABLED
    ? ['/frontpage/:name', '/newsroom/:name']
    : ['/frontpage/:name', '/frontpage', '/newsroom/:name', '/newsroom'],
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
  // Eurosky: full-screen player for a post's video (media time comments)
  PostVideo: '/profile/:name/post/:rkey/video',
  // Eurosky: one moment of a post's video and its comments
  PostMoment: '/profile/:name/post/:rkey/moment/:t',
  // Eurosky: a video's insights for its author
  PostInsights: '/profile/:name/post/:rkey/insights',
  PostImage: '/profile/:name/post/:rkey/image',
  PostEditHistory: '/profile/:name/post/:rkey/edit-history',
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
  ImageCdnSettings: '/settings/network-services/image-cdn',
  AppViewTransferSettings: '/settings/network-services/transfer-app-data',
  PetCompanionSettings: '/settings/pet-companion',
  SupporterSettings: '/settings/supporter',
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
  // EUROSKY: a topic posts chose (src/features/topics)
  PostTopic: '/topics/:topic',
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
  /*
   * EUROSKY: a tile running by itself, by its author's handle (or DID) and
   * its record key. Last, so that no route above, each of which starts with
   * a word of its own, is ever read as an author.
   */
  TileApp: '/:name/app/:rkey',
})
