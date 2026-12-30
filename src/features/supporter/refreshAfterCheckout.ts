import {type QueryClient} from '@tanstack/react-query'

import {createSupporterQueryKey} from './useSupporter'

/** Constellation needs a moment to index a new list item. */
const DELAYS = [8_000, 30_000]

/** Pending refreshes by DID, so a newer activation replaces older ones. */
const pending = new Map<string, ReturnType<typeof setTimeout>[]>()

/**
 * Refreshes the badge lookup for `did` now and again after indexing delays.
 * The timers live outside any screen, so leaving the page right after paying
 * (for example to look at one's own profile) does not drop them.
 */
export function refreshSupporterAfterCheckout(
  queryClient: QueryClient,
  did: string,
) {
  const queryKey = createSupporterQueryKey(did)
  for (const timer of pending.get(did) ?? []) clearTimeout(timer)
  void queryClient.invalidateQueries({queryKey})
  const timers = DELAYS.map((delay, index) =>
    setTimeout(() => {
      void queryClient.invalidateQueries({queryKey})
      if (index === DELAYS.length - 1 && pending.get(did) === timers) {
        pending.delete(did)
      }
    }, delay),
  )
  pending.set(did, timers)
}
