import {useEffect, useRef} from 'react'

import {useSession} from '#/state/session'
import {
  useNewsFeedPrefsMutation,
  useNewsFeedPrefsQuery,
} from '#/features/newsFeed/state/prefs'
import {account, useStorage} from '#/storage'
import {fromAccount, hasNewsChoices, toAccount} from './account'
import {useDevPersona} from './devPersonas'
import {DEFAULT_NEWS_PREFERENCES, type NewsPreferences} from './types'

export * from './types'

/** Storage scope for a reader who is not signed in. */
const SIGNED_OUT = 'pwi'

/**
 * The reader's news preferences, and a way to change them. Everything that
 * reads or writes them goes through here.
 *
 * Signed in, they live on the account, in the private `app.bsky.news.prefs`
 * preference the news feed shares (EUR-787), so they follow the reader to
 * every device. A copy stays on the device (MMKV, `account` storage, key
 * `newsPreferences`) so Today opens without waiting for the account, and
 * choices made before this moved to the account are copied there once.
 * Signed out, the device is the only place.
 */
export function useNewsPreferences() {
  const {currentAccount} = useSession()
  const signedIn = !!currentAccount
  const [stored, setStored] = useStorage(account, [
    currentAccount?.did ?? SIGNED_OUT,
    'newsPreferences',
  ])
  const onDevice: NewsPreferences = {
    ...DEFAULT_NEWS_PREFERENCES,
    ...stored,
  }
  const accountPrefs = useNewsFeedPrefsQuery()
  const {mutate: saveToAccount} = useNewsFeedPrefsMutation()
  const remote = signedIn ? accountPrefs.data : undefined
  const onAccount = hasNewsChoices(remote) ? fromAccount(remote!) : undefined
  /* DEV ONLY: a test persona replaces the reader's preferences (devPersonas.tsx). */
  const persona = useDevPersona()
  const preferences = persona ?? onAccount ?? onDevice

  /*
   * Choices made on this device before they moved to the account: copy them
   * there once the account has answered and holds none of its own.
   */
  const copied = useRef(false)
  const shouldCopy =
    signedIn &&
    accountPrefs.isSuccess &&
    !hasNewsChoices(accountPrefs.data) &&
    stored?.onboarded !== undefined
  useEffect(() => {
    if (!shouldCopy || copied.current) return
    copied.current = true
    saveToAccount(toAccount(onDevice, accountPrefs.data))
  })

  /* Keep the device copy in step with the account. */
  const accountJson = onAccount ? JSON.stringify(onAccount) : undefined
  const deviceJson = JSON.stringify(onDevice)
  useEffect(() => {
    if (accountJson && accountJson !== deviceJson) {
      setStored(JSON.parse(accountJson))
    }
  })

  const save = (next: NewsPreferences) => {
    if (persona) return // DEV ONLY: never save a test persona
    setStored(next)
    if (signedIn) saveToAccount(toAccount(next, accountPrefs.data))
  }
  const update = (change: Partial<NewsPreferences>) => {
    save({...preferences, ...change})
  }
  /** Back to a new reader's preferences, so onboarding runs again. */
  const reset = () => {
    save({...DEFAULT_NEWS_PREFERENCES})
  }
  return {preferences, update, reset, hasSession: signedIn}
}
