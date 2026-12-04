import {useEffect} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'

import {GCTIME, STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {useMaybePdsClient} from '#/state/session'
import {fetchDutchOutlets} from '#/features/news/dutch/queries'
import {type DutchOutletListing} from '#/features/news/dutch/types'
import {
  CAN_READ_PUBLISHERS,
  createPublisherRegistry,
  type Publisher,
  setPublisherRegistry,
} from './registry'

/**
 * Where the registry is read from. The one place that knows about the news
 * API: swap `usePublisherSource` for a public read once the service has one,
 * and the bundled fallback can go with it.
 */
export type PublisherSource = {
  /** Every usable publisher. Rejects when the read fails or is refused. */
  load(): Promise<Publisher[]>
}

/**
 * The news API's outlets, or undefined where this reader cannot ask: the API
 * takes a service-auth token, so it needs a session, and it needs configuring.
 * Only the news product has a registry to fill.
 */
export function usePublisherSource(): PublisherSource | undefined {
  const pdsClient = useMaybePdsClient()
  if (!CAN_READ_PUBLISHERS || !pdsClient) return undefined
  return {
    load: async () => publishersFromOutlets(await fetchDutchOutlets(pdsClient)),
  }
}

/**
 * Only an outlet with a Bluesky account can be read or followed. An outlet
 * with several accounts (its desks and journalists) is its own `did` alone.
 */
export function publishersFromOutlets(
  outlets: readonly DutchOutletListing[],
): Publisher[] {
  const dids = new Set<string>()
  return outlets.flatMap(outlet => {
    if (!outlet.did || dids.has(outlet.did)) return []
    dids.add(outlet.did)
    return {
      id: outlet.slug,
      name: outlet.name,
      domain: outlet.domains[0] ?? '',
      did: outlet.did,
      language: outlet.language ?? undefined,
    }
  })
}

export const createPublisherRegistryQueryKey = () =>
  createQueryKey('publisherRegistry', {}, {persistedVersion: 1})

/**
 * Keeps the registry on the source's last good answer, and on the bundled list
 * where there is none. The answer is persisted, so a returning reader starts
 * on it and it is refreshed behind them. Mounted once, below the session and
 * query providers.
 */
export function PublisherRegistrySync() {
  const source = usePublisherSource()
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: createPublisherRegistryQueryKey(),
    /* Outlets are added by hand, on the order of days. */
    staleTime: STALE.HOURS.ONE,
    gcTime: GCTIME.INFINITY,
    enabled: !!source,
    async queryFn({queryKey}) {
      try {
        return await source!.load()
      } catch (error) {
        /*
         * A failed refresh answers with the last good list rather than
         * failing: only successful queries are persisted, so the error would
         * drop the list from the device as well.
         */
        const last = queryClient.getQueryData<Publisher[]>(queryKey)
        if (last) return last
        throw error
      }
    },
  })
  const publishers = source ? query.data : undefined
  const pending = !!source && query.isPending
  useEffect(() => {
    setPublisherRegistry(createPublisherRegistry(publishers, pending))
  }, [publishers, pending])
  return null
}
