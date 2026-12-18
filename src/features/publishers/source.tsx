import {useEffect, useMemo} from 'react'
import {isDidString} from '@atproto/lex'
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
  PublisherRegistryContext,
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
 * A DID or slug listed twice counts once, and a malformed DID not at all: one
 * would fail the whole `getProfiles` batch it is read in.
 */
export function publishersFromOutlets(
  outlets: readonly DutchOutletListing[],
): Publisher[] {
  const dids = new Set<string>()
  const slugs = new Set<string>()
  return outlets.flatMap(outlet => {
    if (
      !outlet.did ||
      !isDidString(outlet.did) ||
      dids.has(outlet.did) ||
      slugs.has(outlet.slug)
    )
      return []
    dids.add(outlet.did)
    slugs.add(outlet.slug)
    return {
      id: outlet.slug,
      name: outlet.name,
      domain: outlet.domains[0] ?? '',
      did: outlet.did,
      language: outlet.language ?? undefined,
      country: outlet.country ?? undefined,
      kind: outlet.kind?.trim() || undefined,
      themes: outlet.themes,
    }
  })
}

export const createPublisherRegistryQueryKey = () =>
  createQueryKey('publisherRegistry', {}, {persistedVersion: 2})

/**
 * Provides the registry to the tree below, where this build reads one from
 * the news API. Elsewhere (the social product, the API not configured) the
 * module's bundled registry stands and nothing is mounted or re-rendered.
 * Mounted once per account, below the session and query providers.
 */
export function PublisherRegistryProvider({
  children,
}: {
  children: React.ReactNode
}) {
  if (!CAN_READ_PUBLISHERS) return children
  return <LoadedPublisherRegistry>{children}</LoadedPublisherRegistry>
}

/**
 * Keeps the registry on the source's last good answer, and on the bundled list
 * where there is none. The answer is persisted, so a returning reader starts
 * on it and it is refreshed behind them.
 */
function LoadedPublisherRegistry({children}: {children: React.ReactNode}) {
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
  /*
   * A paused query is offline with nothing persisted: the bundled list is the
   * answer until the connection is back, when the query resumes by itself.
   */
  const pending = !!source && query.isPending && !query.isPaused
  const registry = useMemo(
    () => createPublisherRegistry(publishers, pending),
    [publishers, pending],
  )
  /* For code outside React, which is not rendering and can wait a commit. */
  useEffect(() => {
    setPublisherRegistry(registry)
  }, [registry])
  return (
    <PublisherRegistryContext.Provider value={registry}>
      {children}
    </PublisherRegistryContext.Provider>
  )
}
