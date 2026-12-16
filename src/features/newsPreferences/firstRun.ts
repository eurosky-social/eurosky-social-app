import {useEffect} from 'react'

import {type AppNux} from '#/state/queries/nuxs/definitions'
import {useSession} from '#/state/session'
import {
  useOnboardingDispatch,
  useOnboardingState,
} from '#/state/shell/onboarding'
import {PRODUCT} from '#/config/product'
import {
  type NewsFeedPrefs,
  useNewsFeedPrefsQuery,
} from '#/features/newsFeed/state/prefs'
import {account, useStorage} from '#/storage'
import {hasNewsChoices} from './account'
import {onboardedFromNuxs} from './flags'
import {type NewsPreferences} from './types'
import {useAccountNuxs} from './useNewsFlags'

/**
 * What the news app shows a signed-in reader before anything else: news
 * setup (`setup`), nothing yet while their account is asked (`wait`), or the
 * app (`app`).
 */
export type NewsFirstRun = 'setup' | 'wait' | 'app'

/** The account's news prefs and flags, as far as the app has read them. */
export type AccountPrefsState =
  | {status: 'pending'}
  | {status: 'error'}
  | {status: 'success'; prefs: NewsFeedPrefs | null; nuxs: readonly AppNux[]}

/**
 * Whether news setup has to run. It runs once per account: how it ended is
 * kept on the account (the `NewsSetup` flag, EUR-847), so a new device or a
 * cleared browser does not run it again, and a reader who left before the
 * end gets it again (EUR-854).
 */
export function decideNewsFirstRun({
  signedIn,
  justSignedUp,
  onDevice,
  accountPrefs,
}: {
  signedIn: boolean
  /**
   * The account was created on this device and setup has not finished:
   * known before the account answers, so setup opens without a pause.
   */
  justSignedUp: boolean
  /** How the first run ended, as this device remembers it. */
  onDevice: NewsPreferences['onboarded']
  accountPrefs: AccountPrefsState
}): NewsFirstRun {
  if (!signedIn) return 'app'
  if (accountPrefs.status === 'success') {
    /*
     * The flag decides. Prefs that still hold the old `onboarded` field
     * count until it is moved to the flag. An account that holds none of our
     * choices yet gets this device's copy (see useNewsPreferences), so the
     * device decides, as it does there.
     */
    const onboarded =
      onboardedFromNuxs(accountPrefs.nuxs) ??
      (hasNewsChoices(accountPrefs.prefs)
        ? accountPrefs.prefs?.onboarded
        : onDevice)
    return onboarded ? 'app' : 'setup'
  }
  if (onDevice) return 'app'
  if (justSignedUp) return 'setup'
  /*
   * An account that can't be read (offline, a PDS error) never blocks the
   * app: setup is offered again the next time it opens.
   */
  return accountPrefs.status === 'pending' ? 'wait' : 'app'
}

/** Storage scope for a reader who is not signed in, as in useNewsPreferences. */
const SIGNED_OUT = 'pwi'

/**
 * Whether the news app opens on news setup. Only the news app has it: in
 * the social app this is always `app`.
 *
 * Sign-up starts Bluesky's onboarding (the app's sign-up and the
 * eurosky.social sign-up page both do). The news app does not show it: here
 * it only says the account is brand new, and it is closed once setup is done.
 */
export function useNewsFirstRun(): NewsFirstRun {
  const {currentAccount} = useSession()
  const enabled = PRODUCT.id === 'news' && !!currentAccount
  const [stored] = useStorage(account, [
    currentAccount?.did ?? SIGNED_OUT,
    'newsPreferences',
  ])
  const query = useNewsFeedPrefsQuery({enabled})
  const {nuxs, isError: nuxsFailed} = useAccountNuxs()
  const onboarding = useOnboardingState()
  const onboardingDispatch = useOnboardingDispatch()

  const firstRun = enabled
    ? decideNewsFirstRun({
        signedIn: true,
        justSignedUp: onboarding.isActive,
        onDevice: stored?.onboarded,
        /*
         * Prefs once read count even if a later refetch fails, so a reader
         * part way through setup is never sent out of it.
         */
        accountPrefs:
          query.data !== undefined && nuxs
            ? {status: 'success', prefs: query.data, nuxs}
            : query.isError || nuxsFailed
              ? {status: 'error'}
              : {status: 'pending'},
      })
    : 'app'

  const closeSignUp = enabled && onboarding.isActive && firstRun === 'app'
  useEffect(() => {
    if (closeSignUp) onboardingDispatch({type: 'finish'})
  }, [closeSignUp, onboardingDispatch])

  return firstRun
}
