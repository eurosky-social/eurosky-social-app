import {NEWS_V2_ENABLED} from '#/features/newsFeed/config'

/**
 * Whether supplements exist in this build: their pages, the **Supplements**
 * button on an owner's frontpage, the picker's **Supplements** tab, and
 * supplements pinned on frontpages.
 *
 * Opt-in per build with EXPO_PUBLIC_ENABLE_SUPPLEMENTS=true, and only with news
 * v2, whose frontpages and article search they build on. When off, their
 * routes resolve to Not Found and a frontpage leaves out any supplement pinned
 * on it, though the record keeps it.
 */
export const SUPPLEMENTS_ENABLED =
  process.env.EXPO_PUBLIC_ENABLE_SUPPLEMENTS === 'true' && NEWS_V2_ENABLED
