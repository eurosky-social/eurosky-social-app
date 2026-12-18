import {useEffect, useRef} from 'react'

import {Nux} from '#/state/queries/nuxs/definitions'
import {useSession} from '#/state/session'
import {
  makeDefaultNewsFeedPrefs,
  useNewsFeedPrefsMutation,
  useNewsFeedPrefsQuery,
} from '#/features/newsFeed/state/prefs'
import {account, useStorage} from '#/storage'
import {fromAccount, hasNewsChoices, hasOldFields, toAccount} from './account'
import {
  NEWS_NUX_IDS,
  onboardedFromNuxs,
  setupNux,
  welcomedFromNuxs,
  welcomeNux,
} from './flags'
import {DEFAULT_NEWS_PREFERENCES, type NewsPreferences} from './types'
import {useAccountNuxs, useNewsFlags} from './useNewsFlags'

export * from './types'

/** Storage scope for a reader who is not signed in. */
const SIGNED_OUT = 'pwi'

/**
 * Choices saved on this device before "Where do you live?" went
 * (2026-12-18) may still hold `home`: it becomes the first place.
 */
function withoutHome(
  stored: (NewsPreferences & {home?: string}) | undefined,
): NewsPreferences {
  const {home, ...rest} = {...DEFAULT_NEWS_PREFERENCES, ...stored}
  if (!home || rest.places.includes(home)) return rest
  return {...rest, places: [home, ...rest.places]}
}

/*
 * Accounts whose old fields were moved, or whose device copy was copied up,
 * in this session: every screen using the preferences runs the same check,
 * and the move only needs one of them.
 */
const moved = new Set<string>()

/**
 * The reader's news preferences, and a way to change them. Everything that
 * reads or writes them goes through here.
 *
 * Signed in, they live on the account (EUR-787, EUR-847), so they follow the
 * reader to every device: the choices in the private `app.bsky.news.prefs`
 * preference the news feed shares, and whether setup ran and the welcome was
 * seen in two NUX flags (`flags.ts`). A copy stays on the device (MMKV,
 * `account` storage, key `newsPreferences`) so Today opens without waiting
 * for the account, and choices made before this moved to the account are
 * copied there once. Signed out, the device is the only place.
 */
export function useNewsPreferences() {
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const signedIn = !!did
  const [stored, setStored] = useStorage(account, [
    did ?? SIGNED_OUT,
    'newsPreferences',
  ])
  const onDevice = withoutHome(stored)
  const accountPrefs = useNewsFeedPrefsQuery()
  const {mutate: saveToAccount} = useNewsFeedPrefsMutation()
  const {nuxs} = useAccountNuxs()
  const flags = useNewsFlags()

  /* What the account holds, once both its prefs and its flags are read. */
  const accountRead = signedIn && accountPrefs.isSuccess && !!nuxs
  const remote = accountRead ? accountPrefs.data : undefined
  const accountNuxs = accountRead ? nuxs : undefined
  const ranOnAccount = !!accountNuxs && !!onboardedFromNuxs(accountNuxs)
  const onAccount =
    accountNuxs && (hasNewsChoices(remote) || ranOnAccount)
      ? fromAccount(remote ?? makeDefaultNewsFeedPrefs(), accountNuxs)
      : undefined
  const preferences = onAccount ?? onDevice

  /**
   * Sets or clears the account's flags to match `next`. Setting and clearing
   * are safe to repeat, so when the flags are not known yet they are written
   * anyway.
   */
  const syncFlags = (next: NewsPreferences) => {
    const known = accountNuxs !== undefined
    const onboarded = accountNuxs ? onboardedFromNuxs(accountNuxs) : undefined
    const welcomed = accountNuxs ? welcomedFromNuxs(accountNuxs) : undefined
    if (!next.onboarded) {
      if (!known || onboarded) void flags.clear(NEWS_NUX_IDS)
      return
    }
    if (!known || onboarded !== next.onboarded) {
      void flags.set(setupNux(next.onboarded))
    }
    if (next.welcomed === true && welcomed !== true) {
      void flags.set(welcomeNux())
    } else if (next.welcomed === false && (!known || welcomed)) {
      void flags.clear([Nux.NewsTodayWelcome])
    }
  }

  const save = (next: NewsPreferences) => {
    setStored(next)
    if (!signedIn) return
    saveToAccount(toAccount(next, accountPrefs.data))
    syncFlags(next)
  }

  /*
   * Once the account is read, two one-off moves:
   * - prefs that still hold the old fields (`home`, `places`, `name`,
   *   `onboarded`, `welcomed`) are saved again, which moves the places to
   *   interests, sets the flags, and drops the old fields;
   * - choices made on this device before they moved to the account are
   *   copied there, if the account holds none of its own.
   */
  const shouldMove = accountRead && hasOldFields(accountPrefs.data)
  const shouldCopy =
    accountRead &&
    !hasNewsChoices(accountPrefs.data) &&
    !ranOnAccount &&
    stored?.onboarded !== undefined
  const pending = useRef(false)
  useEffect(() => {
    if (!did || moved.has(did) || pending.current) return
    if (shouldMove) {
      pending.current = true
      moved.add(did)
      save(preferences)
    } else if (shouldCopy) {
      pending.current = true
      moved.add(did)
      save(onDevice)
    }
  })

  /* Keep the device copy in step with the account. */
  const accountJson = onAccount ? JSON.stringify(onAccount) : undefined
  const deviceJson = JSON.stringify(onDevice)
  useEffect(() => {
    if (accountJson && accountJson !== deviceJson) {
      setStored(JSON.parse(accountJson))
    }
  })

  const update = (change: Partial<NewsPreferences>) => {
    save({...preferences, ...change})
  }
  /** Back to a new reader's preferences, so onboarding runs again. */
  const reset = () => {
    save({...DEFAULT_NEWS_PREFERENCES})
  }
  return {preferences, update, reset, hasSession: signedIn}
}
