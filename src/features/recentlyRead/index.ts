import {useEffect} from 'react'

import {useSession} from '#/state/session'
import {account, useStorage} from '#/storage'
import {type RecentRead} from './types'

export {type RecentRead} from './types'

/** How many reads are kept: the last 20, as You's Recent tab shows them. */
export const RECENTLY_READ_KEPT = 20

/** Storage scope for a reader who is not signed in. */
const SIGNED_OUT = 'pwi'

/*
 * Reading is recorded on this device only, per account, as Barry agreed for
 * the first version of You (EUR-765). Nothing is sent anywhere.
 */

/**
 * Adds a read to the front of `reads`, dropping an older read of the same
 * page and anything past the number kept.
 */
export function addRead(
  reads: readonly RecentRead[] | undefined,
  read: RecentRead,
): RecentRead[] {
  return [read, ...(reads ?? []).filter(r => r.href !== read.href)].slice(
    0,
    RECENTLY_READ_KEPT,
  )
}

/** What the reader opened on this device, newest first, and a way to clear it. */
export function useRecentlyRead() {
  const {currentAccount} = useSession()
  const [reads, setReads] = useStorage(account, [
    currentAccount?.did ?? SIGNED_OUT,
    'recentlyRead',
  ])
  return {
    reads: reads ?? [],
    clear: () => setReads([]),
  }
}

/**
 * Records that the reader opened a page, once its title is known. Opening
 * the same page again moves it back to the front.
 */
export function useRecordRead(read: Omit<RecentRead, 'at'> | undefined) {
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  const href = read?.href
  const title = read?.title
  const kind = read?.kind
  const source = read?.source
  const image = read?.image
  useEffect(() => {
    if (!did || !href || !title || !kind) return
    const scopes: [string, 'recentlyRead'] = [did, 'recentlyRead']
    account.set(
      scopes,
      addRead(account.get(scopes), {
        href,
        kind,
        title,
        source,
        image,
        at: Date.now(),
      }),
    )
  }, [did, href, title, kind, source, image])
}
