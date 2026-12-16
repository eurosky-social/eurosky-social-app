import {Platform} from 'react-native'

/**
 * EUROSKY: build-time switch for the experimental web build (e.mu.social,
 * `.github/environments/experimental.env`). Off unless a web build sets
 * `EXPO_PUBLIC_EXPERIMENTAL_WEB=true`; always off in the native apps,
 * whatever the setting.
 *
 * Everything it gates stays out of production, staging and the phone
 * builds: hosted minis, pinned minis, the floating mini window and the
 * changes to the side menu and the right column that come with them.
 *
 * Reads `Platform.OS` rather than `#/env`, so that importing it (through
 * `#/routes`, for one) does not load the app's whole environment.
 */
export const EXPERIMENTAL_WEB_ENABLED: boolean =
  Platform.OS === 'web' && process.env.EXPO_PUBLIC_EXPERIMENTAL_WEB === 'true'

/**
 * Where the experimental web build lives. A link to a page only that build
 * has (`/journeys`, `/weather`) points here: the main site has no such page.
 */
export const EXPERIMENTAL_WEB_ORIGIN = 'https://e.mu.social'
