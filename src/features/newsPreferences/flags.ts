import {type AppNux, Nux} from '#/state/queries/nuxs/definitions'
import {type NewsPreferences} from './types'

/*
 * Whether news setup ran, and whether the welcome on Today was seen, are kept
 * on the account as two of Bluesky's NUX flags (private preferences), not in
 * the news prefs (EUR-847).
 */

/** How news setup ended, from the account's flags: undefined if it never ran. */
export function onboardedFromNuxs(
  nuxs: readonly AppNux[],
): NewsPreferences['onboarded'] {
  const setup = nuxs.find(
    (nux): nux is Extract<AppNux, {id: Nux.NewsSetup}> =>
      nux.id === Nux.NewsSetup,
  )
  if (!setup?.completed) return undefined
  return setup.data?.ended ?? 'done'
}

/**
 * Whether the welcome on Today was seen. Undefined until setup has run, so a
 * reader who never ran setup gets no welcome.
 */
export function welcomedFromNuxs(
  nuxs: readonly AppNux[],
): NewsPreferences['welcomed'] {
  if (!onboardedFromNuxs(nuxs)) return undefined
  return !!nuxs.find(nux => nux.id === Nux.NewsTodayWelcome)?.completed
}

/** The flag that says news setup ran, and how it ended. */
export function setupNux(ended: 'done' | 'skipped'): AppNux {
  return {id: Nux.NewsSetup, completed: true, data: {ended}}
}

/** The flag that says the welcome on Today was seen. */
export function welcomeNux(): AppNux {
  return {id: Nux.NewsTodayWelcome, completed: true, data: undefined}
}

/** Both flags' ids, to clear them when setup is started over. */
export const NEWS_NUX_IDS: readonly string[] = [
  Nux.NewsSetup,
  Nux.NewsTodayWelcome,
]
