// @ts-check
const pkg = require('./package.json')
const {getNativeQueries} = require('./src/components/ShareDialog/catalog.ts')

/**
 * FCM config for Android push (Firebase project mu-social-c7914, app
 * social.mu.app; Courier sends with the same project's key). Gitignored (see
 * .gitignore), so EAS never uploads a local copy: EAS builds get it from the
 * GOOGLE_SERVICES_JSON file variable of their EAS environment, which holds the
 * path of the file on the builder. Local builds can still use
 * ./google-services.json. When neither exists we omit the key entirely so
 * prebuild doesn't fail trying to copy a missing file; Android remote push
 * just isn't configured on that build. We probe with `require.resolve`
 * (module-relative, like the requires above) to avoid importing the
 * `fs`/`path` builtins, which the lint config forbids here.
 */
const GOOGLE_SERVICES_FILE = (() => {
  if (process.env.GOOGLE_SERVICES_JSON) {
    return process.env.GOOGLE_SERVICES_JSON
  }
  try {
    require.resolve('./google-services.json')
    return './google-services.json'
  } catch {
    console.warn(
      '[app.config] google-services.json not found - building without Android FCM config.',
    )
    return undefined
  }
})()
/**
 * Single brand config (src/config/brand.json; see brand.schema.json). Shared
 * with the in-app adapters, the web codegen and the Workers. Native chrome
 * renders before any per-user accent is known, so it uses the shipped default
 * accent.
 * @type {{name: string, hosts: string[], socialHandle: string, colors: {accents: Record<string, Record<string, string>>, defaultAccent: string}, ios: {bundleIdentifier: string, teamId: string, universalLinks: boolean}, android: {package: string, sha256CertFingerprints: string[]}}}
 */
const brand = require('./src/config/brand.json')
const brandMeta = brand
const BRAND_ACCENT = brand.colors.accents[brand.colors.defaultAccent]
const APPLE_TEAM_ID = process.env.EXPO_APPLE_TEAM_ID ?? brand.ios.teamId

/*
 * EUROSKY: tiles play on iOS in a WebView on a hosted page (see
 * src/features/tiles/README.md). WKWebView only gives service workers, which
 * the tile runtime needs, to app-bound domains, so the page's domain and the
 * loading server's go in WKAppBoundDomains (subdomains included; ten at most).
 */
const TILES_HOST_URL = String(
  process.env.EXPO_PUBLIC_TILES_HOST_URL ??
    'https://mu.webtil.es/.well-known/web-tiles/host/',
)
const TILES_LOAD_DOMAIN = String(
  process.env.EXPO_PUBLIC_TILES_LOAD_DOMAIN ?? 'load.mu.webtil.es',
)
const TILES_APP_BOUND_DOMAINS = Array.from(
  new Set([
    new URL(TILES_HOST_URL).hostname,
    TILES_LOAD_DOMAIN.replace(/^https?:\/\//, '')
      .replace(/:\d+$/, '')
      .replace(/^load\./, ''),
  ]),
)

/**
 * @param {import('@expo/config-types').ExpoConfig} _config
 * @returns {{ expo: import('@expo/config-types').ExpoConfig }}
 */
module.exports = function (_config) {
  /**
   * App version number. Should be incremented as part of a release cycle.
   */
  const VERSION = pkg.version

  /**
   * Uses built-in Expo env vars
   *
   * @see https://docs.expo.dev/build-reference/variables/#built-in-environment-variables
   */
  const PLATFORM = process.env.EAS_BUILD_PLATFORM ?? 'web'

  const IS_TESTFLIGHT = process.env.EXPO_PUBLIC_ENV === 'testflight'
  const IS_PRODUCTION = process.env.EXPO_PUBLIC_ENV === 'production'
  const IS_E2E = process.env.EXPO_PUBLIC_ENV === 'e2e'
  const IS_DEV = !IS_TESTFLIGHT && !IS_PRODUCTION

  const USE_SENTRY = Boolean(process.env.SENTRY_AUTH_TOKEN)

  /**
   * Apps the share sheet can detect, generated from the share platform
   * catalog. Changing these needs a native build.
   */
  const SHARE_PLATFORM_QUERIES = getNativeQueries()

  const IOS_ICON_FILE =
    PLATFORM === 'web' // web build doesn't like .icon files
      ? './assets/app-icons/ios_icon_default_next.png'
      : IS_TESTFLIGHT
        ? './assets/app-icons/ios_icon_testflight.icon'
        : './assets/app-icons/ios_icon_default.icon'

  return {
    expo: {
      version: VERSION,
      name: 'mu',
      slug: 'mu-social',
      scheme: 'bluesky',
      // Expo org slug (the developer org, not the app's store brand). Must match
      // the account/org that owns the EAS project (created via `eas init`).
      owner: 'eurosky',
      runtimeVersion: {
        policy: 'appVersion',
      },
      // mu mark. On web this is the source for the PWA / apple-touch-icon
      // (iOS "Add to Home Screen"); ios_icon_default_next.png is the mu
      // full-bleed tile. Native build uses the .icon files (ios.icon below) -
      // that rebrand is a separate pass.
      icon: './assets/app-icons/ios_icon_default_next.png',
      userInterfaceStyle: 'automatic',
      primaryColor: BRAND_ACCENT.primary_500,
      ios: {
        // iPhone-only for now; iPads run the iPhone layout in compatibility mode.
        supportsTablet: false,
        bundleIdentifier: brand.ios.bundleIdentifier,
        /*
         * EUROSKY: links to our own hosts open in the app (universal links).
         * iOS checks the claim against the host's
         * /.well-known/apple-app-site-association, which the web build writes
         * from brand.json (scripts/gen-app-links.js) and which also says which
         * paths the app takes. The App ID needs the Associated Domains
         * capability, and its provisioning profile has to be made after that.
         */
        ...(brand.ios.universalLinks
          ? {associatedDomains: brand.hosts.map(host => `applinks:${host}`)}
          : {}),
        buildNumber: process.env.BSKY_IOS_BUILD_NUMBER ?? '1',
        appleTeamId: APPLE_TEAM_ID,
        config: {
          usesNonExemptEncryption: false,
        },
        icon: IOS_ICON_FILE,
        infoPlist: {
          UISupportedInterfaceOrientations: ['UIInterfaceOrientationPortrait'],
          WKAppBoundDomains: TILES_APP_BOUND_DOMAINS,
          CADisableMinimumFrameDurationOnPhone: true,
          UIBackgroundModes: ['remote-notification'],
          NSUserActivityTypes: ['INSendMessageIntent'],
          LSApplicationQueriesSchemes: SHARE_PLATFORM_QUERIES.iosSchemes,
          NSCameraUsageDescription:
            'Used for profile pictures, posts, and other kinds of content.',
          NSPhotoLibraryAddUsageDescription:
            'Used to save images to your library.',
          NSPhotoLibraryUsageDescription:
            'Used for profile pictures, posts, and other kinds of content',
          CFBundleSpokenName: 'mu',
          CFBundleLocalizations: [
            'en',
            'an',
            'ast',
            'ca',
            'cs',
            'cy',
            'da',
            'de',
            'el',
            'eo',
            'es',
            'eu',
            'fi',
            'fr',
            'fy',
            'ga',
            'gd',
            'gl',
            'hi',
            'hu',
            'ia',
            'id',
            'it',
            'ja',
            'km',
            'ko',
            'ne',
            'nl',
            'pl',
            'pt-BR',
            'pt-PT',
            'ro',
            'ru',
            'sv',
            'th',
            'tr',
            'uk',
            'vi',
            'yue',
            'zh-Hans',
            'zh-Hant',
          ],
        },
        entitlements: {
          'com.apple.developer.kernel.increased-memory-limit': true,
          'com.apple.developer.kernel.extended-virtual-addressing': true,
          'com.apple.security.application-groups': ['group.social.mu.app'],
          'com.apple.developer.usernotifications.communication': true,
          // 'com.apple.developer.device-information.user-assigned-device-name': true,
          'com.apple.developer.declared-age-range': true,
        },
        privacyManifests: {
          NSPrivacyCollectedDataTypes: [
            {
              NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCrashData',
              NSPrivacyCollectedDataTypeLinked: false,
              NSPrivacyCollectedDataTypeTracking: false,
              NSPrivacyCollectedDataTypePurposes: [
                'NSPrivacyCollectedDataTypePurposeAppFunctionality',
              ],
            },
            {
              NSPrivacyCollectedDataType:
                'NSPrivacyCollectedDataTypePerformanceData',
              NSPrivacyCollectedDataTypeLinked: false,
              NSPrivacyCollectedDataTypeTracking: false,
              NSPrivacyCollectedDataTypePurposes: [
                'NSPrivacyCollectedDataTypePurposeAppFunctionality',
              ],
            },
            {
              NSPrivacyCollectedDataType:
                'NSPrivacyCollectedDataTypeOtherDiagnosticData',
              NSPrivacyCollectedDataTypeLinked: false,
              NSPrivacyCollectedDataTypeTracking: false,
              NSPrivacyCollectedDataTypePurposes: [
                'NSPrivacyCollectedDataTypePurposeAppFunctionality',
              ],
            },
          ],
          NSPrivacyAccessedAPITypes: [
            {
              NSPrivacyAccessedAPIType:
                'NSPrivacyAccessedAPICategoryFileTimestamp',
              NSPrivacyAccessedAPITypeReasons: ['C617.1', '3B52.1', '0A2A.1'],
            },
            {
              NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
              NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
            },
            {
              NSPrivacyAccessedAPIType:
                'NSPrivacyAccessedAPICategorySystemBootTime',
              NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
            },
            {
              NSPrivacyAccessedAPIType:
                'NSPrivacyAccessedAPICategoryUserDefaults',
              NSPrivacyAccessedAPITypeReasons: ['CA92.1', '1C8F.1'],
            },
          ],
        },
      },
      android: {
        icon: './assets/app-icons/android_icon_default_next.png',
        adaptiveIcon: {
          foregroundImage: './assets/icon-android-foreground.png',
          monochromeImage: './assets/icon-android-monochrome.png',
          backgroundColor: BRAND_ACCENT.primary_500,
        },
        googleServicesFile: GOOGLE_SERVICES_FILE,
        package: brand.android.package,
        /*
         * Uploads use the system picker; saves only write app-created media.
         * Block permissions also contributed by native libraries/config plugins.
         * Keep WRITE_EXTERNAL_STORAGE for saving on Android 10 and older.
         */
        blockedPermissions: [
          'android.permission.READ_MEDIA_IMAGES',
          'android.permission.READ_MEDIA_VIDEO',
          'android.permission.READ_MEDIA_AUDIO',
          'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
          'android.permission.READ_EXTERNAL_STORAGE',
          'android.permission.ACCESS_MEDIA_LOCATION',
          'android.permission.ACCESS_FINE_LOCATION',
        ],
        intentFilters: [
          /*
           * EUROSKY: links to our own hosts open in the app. Android only
           * does so once it has verified the claim against the host's
           * /.well-known/assetlinks.json, which the web build writes from
           * brand.json (scripts/gen-app-links.js).
           *
           * The bare root is left to the browser (the pattern needs
           * something after the slash): web sign-in comes back to
           * https://<host>/?code=..., and the app taking that redirect would
           * break signing in to the site on a phone that has the app.
           */
          {
            action: 'VIEW',
            autoVerify: true,
            data: brand.hosts.map(host => ({
              scheme: 'https',
              host,
              pathPattern: '/..*',
            })),
            category: ['BROWSABLE', 'DEFAULT'],
          },
          /*
           * Lets users opt in to opening bsky.app links here via Android's
           * "Open by default" settings. bsky.app's assetlinks.json doesn't
           * list this app, so the filter is unverified (no autoVerify) and
           * Android never makes it the default on its own.
           *
           * Android 11 and older verify every host of every filter together,
           * so there this unverifiable host keeps ours from being verified
           * too: links to our hosts offer the app in the "Open with" chooser
           * instead of opening it directly. Android 12+ verifies per host.
           */
          {
            action: 'VIEW',
            data: [{scheme: 'https', host: 'bsky.app'}],
            category: ['BROWSABLE', 'DEFAULT'],
          },
        ],
      },
      web: {
        name: brandMeta.name,
        bundler: 'metro',
        favicon: './assets/favicon.png',
        // Brand default-accent primary_500 (from src/config/brand.json).
        // Drives the PWA manifest theme_color and the <meta name="theme-color">,
        // i.e. the Chrome Custom Tab toolbar when opening links from the
        // installed PWA on Android. Web-only override; native keeps primaryColor
        // (expo-pwa: theme_color = web.themeColor ?? primaryColor).
        themeColor: BRAND_ACCENT.primary_500,
      },
      /*
       * OTA delivery is intentionally disabled until Mu owns the update
       * service and signing key. Keep expo-updates installed so this can be
       * restored without changing the runtime integration.
       */
      updates: {
        enabled: false,
      },
      plugins: [
        [
          'expo-dev-client',
          {
            toolsButton: false,
            ...(IS_E2E
              ? {
                  launchMode: 'most-recent',
                  skipOnboarding: true,
                  showMenuAtLaunch: false,
                  ios: {
                    defaultLaunchURL: 'http://localhost:8081',
                  },
                  android: {
                    defaultLaunchURL: 'http://10.0.2.2:8081',
                  },
                }
              : {}),
          },
        ],
        'expo-asset',
        'expo-sharing',
        'expo-video',
        [
          'expo-camera',
          {
            microphonePermission: false,
            recordAudioAndroid: false,
          },
        ],
        [
          'expo-image-picker',
          {
            microphonePermission: false,
          },
        ],
        [
          'expo-media-library',
          {
            preventAutomaticLimitedAccessAlert: true,
          },
        ],
        [
          'expo-localization',
          {
            /*
             * React Native 0.88 fixed Android RTL detection, which until then
             * always reported LTR. Opt out so Android keeps rendering LTR like
             * iOS, until RTL layouts get a proper QA pass.
             */
            supportsRTL: false,
          },
        ],
        'expo-web-browser',
        // Upstream's trending topics widget (expo-widgets, expo-background-task,
        // withTrendingWidget) is disabled in mu.
        [
          'react-native-nano-icons',
          {
            /*
             * One font per codegen directory under `assets/icons/`, see
             * `scripts/icons/README.md`.
             */
            iconSets: ['ui', 'brands', 'community'].map(lane => ({
              inputDir: `./assets/icons/${lane}`,
              outputDir: './assets/nano-icons/nanoicons',
              fontFamily: `icons-${lane}`,
            })),
          },
        ],
        /*
         * Mods run in reverse registration order. Register the system bars
         * plugin before expo-navigation-bar, which removes
         * `android:windowLightNavigationBar` when no `style` is set.
         */
        './plugins/withAndroidStylesSystemBarsPlugin.js',
        ['expo-navigation-bar', {enforceContrast: false}],
        /*
         * Expo runs Gradle mods in reverse registration order. Keep Bitdrift
         * before Sentry so its plugins block is prepended after Sentry's apply
         * statement and remains at the top, as required by Gradle.
         */
        [
          '@bitdrift/react-native',
          {
            networkInstrumentation: true,
          },
        ],
        ...(USE_SENTRY
          ? [
              /** @type {[string, any]} */ ([
                '@sentry/react-native/expo',
                {
                  organization: 'eurosky',
                  project: 'app',
                  url: 'https://sentry.io',
                  experimental_android: {
                    enableAndroidGradlePlugin: true,
                  },
                },
              ]),
            ]
          : []),
        [
          'expo-build-properties',
          {
            ios: {
              deploymentTarget: '16.4',
              buildReactNativeFromSource: true,
              ccacheEnabled: IS_DEV,
              cxxLanguageStandard: 'c++23',
              extraPods: [
                {
                  name: 'MCEmojiPicker',
                  git: 'https://github.com/bluesky-social/MCEmojiPicker.git',
                  branch: 'main',
                },
              ],
            },
            android: {
              compileSdkVersion: 37,
              targetSdkVersion: 36,
              buildToolsVersion: '37.0.0',
              buildReactNativeFromSource: true,
              enableMinifyInReleaseBuilds: true,
            },
          },
        ],
        [
          'expo-notifications',
          {
            icon: './assets/icon-android-notification.png',
            color: BRAND_ACCENT.primary_500,
            sounds: PLATFORM === 'ios' ? ['assets/dm.aiff'] : ['assets/dm.mp3'],
          },
        ],
        './plugins/withGradleJVMHeapSizeIncrease.js',
        './plugins/withAndroidManifestLargeHeapPlugin.js',
        './plugins/withAndroidManifestFCMIconPlugin.js',
        './plugins/withAndroidManifestIntentQueriesPlugin.js',
        [
          './plugins/withAndroidManifestSharePlatformQueriesPlugin.js',
          {
            packages: SHARE_PLATFORM_QUERIES.androidPackages,
            schemes: SHARE_PLATFORM_QUERIES.androidSchemes,
          },
        ],
        './plugins/withAndroidManifestOptionalCameraPlugin.js',
        './plugins/withAndroidStylesAccentColorPlugin.js',
        './plugins/withAndroidNoJitpackPlugin.js',
        './plugins/withAndroidPreparedTextLayoutPlugin.js',
        './plugins/withAndroidComposeVersion.js',
        './plugins/withIOSWindowingControlStyle.js',
        './plugins/shareExtension/withShareExtensions.js',
        './plugins/notificationsExtension/withNotificationsExtension.js',
        [
          'expo-font',
          {
            ios: {
              /*
               * Uncompressed TTF rather than WOFF2: iOS decompresses WOFF2
               * fonts on every launch, which took ~200 ms of the startup
               * critical path. These are the same Inter 4.001 fonts as the
               * WOFF2 files used on web.
               */
              fonts: [
                './assets/fonts/inter/InterVariable.ttf',
                './assets/fonts/inter/InterVariable-Italic.ttf',
              ],
            },
            android: {
              fonts: [
                './assets/fonts/inter/InterVariable.woff2',
                './assets/fonts/inter/InterVariable-Italic.woff2',
                './assets/fonts/inter/Inter-Regular.otf',
                './assets/fonts/inter/Inter-Italic.otf',
                './assets/fonts/inter/Inter-Medium.otf',
                './assets/fonts/inter/Inter-MediumItalic.otf',
                './assets/fonts/inter/Inter-SemiBold.otf',
                './assets/fonts/inter/Inter-SemiBoldItalic.otf',
                './assets/fonts/inter/Inter-Bold.otf',
                './assets/fonts/inter/Inter-BoldItalic.otf',
              ],
            },
          },
        ],
        [
          'expo-splash-screen',
          {
            ios: {
              enableFullScreenImage_legacy: true, // iOS only
              backgroundColor: BRAND_ACCENT.primary_500,
              image: './assets/splash/splash.png',
              resizeMode: 'cover',
              dark: {
                enableFullScreenImage_legacy: true, // iOS only
                backgroundColor: BRAND_ACCENT.primary_900,
                image: './assets/splash/splash-dark.png',
                resizeMode: 'cover',
              },
            },
            android: {
              backgroundColor: BRAND_ACCENT.primary_500,
              image: './assets/splash/android-splash-logo-white.png',
              imageWidth: 102, // even division of 306px
              dark: {
                backgroundColor: BRAND_ACCENT.primary_900,
                image: './assets/splash/android-splash-logo-white.png',
                imageWidth: 102,
              },
            },
          },
        ],
        [
          '@bsky.app/expo-dynamic-app-icon',
          {
            /**
             * Default set
             */
            default_light: {
              ios: './assets/app-icons/ios_icon_legacy_light.png',
              android: './assets/app-icons/android_icon_legacy_light.png',
              prerendered: true,
            },
            default_dark: {
              ios: './assets/app-icons/ios_icon_legacy_dark.png',
              android: './assets/app-icons/android_icon_legacy_dark.png',
              prerendered: true,
            },
          },
        ],
        ['expo-screen-orientation'],
        [
          'expo-location',
          {
            locationWhenInUsePermission:
              'mu uses your approximate location via GPS to determine the content and features available in your region.',
            locationAlwaysAndWhenInUsePermission: false,
            locationAlwaysPermission: false,
            motionUsagePermission: false,
            locationFullAccuracyPermission: false,
            isIosReducedAccuracyByDefault: true,
          },
        ],
        [
          'expo-contacts',
          {
            contactsPermission:
              'Allow mu to access your contacts for friend discovery. You can opt out at any time.',
          },
        ],
      ],
      extra: {
        eas: {
          build: {
            experimental: {
              ios: {
                appExtensions: [
                  {
                    targetName: 'Share-with-Bluesky',
                    bundleIdentifier: 'social.mu.app.Share-with-Bluesky',
                    entitlements: {
                      'com.apple.security.application-groups': [
                        'group.social.mu.app',
                      ],
                    },
                  },
                  {
                    targetName: 'BlueskyNSE',
                    bundleIdentifier: 'social.mu.app.BlueskyNSE',
                    entitlements: {
                      'com.apple.security.application-groups': [
                        'group.social.mu.app',
                      ],
                    },
                  },
                ],
              },
            },
          },
          // PLACEHOLDER: replaced by `eas init` (or paste the id from the
          // Eurosky EAS project). Builds will fail until this is a real id.
          projectId: '52e14cdd-ab10-4b16-a0f4-fc918a9fa323',
        },
      },
      experiments: {
        // Mu serves Metro's export at the origin root, not through bskyweb.
        baseUrl: '',
        buildCacheProvider: 'eas',
      },
    },
  }
}
