import {useEffect, useRef, useState} from 'react'
import {type HandleString} from '@atproto/syntax'
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {logger} from '#/logger'
import {STALE} from '#/state/queries'
import {RQKEY as profileQueryKey} from '#/state/queries/profile'
import {createQueryKey} from '#/state/queries/util'
import {
  useAppviewClient,
  usePdsClient,
  useSession,
  useSessionApi,
} from '#/state/session'
import {OAUTH_BASE_URL} from '#/config/oauth'
import {IS_WEB} from '#/env'
import {com} from '#/lexicons'
import {
  checkAvailability,
  type CheckoutItem,
  createCheckout,
  getOrder,
  getRequirements,
  isOrderSettled,
  listPricing,
  type OrderItem,
  type PaymentMethod,
  type Registrant,
  type TldPricing,
} from './api/partner'
import {
  ensureAtprotoTxtRecord,
  listMarqueDomains,
  publishRegisteredDomain,
  type SpaceAccess,
} from './api/records'
import {findDomainForHandle} from './handle'
import {pageOfTlds, parseSearch, rankTlds} from './search'

const marquePricingQueryKeyRoot = 'marque-pricing'
const marqueDomainSearchQueryKeyRoot = 'marque-domain-search'
const marqueRequirementsQueryKeyRoot = 'marque-requirements'
const marqueOrderQueryKeyRoot = 'marque-order'
const marqueDomainsQueryKeyRoot = 'marque-domains'

/** TLDs Marque offers, with their standard yearly prices. */
export function useMarquePricingQuery() {
  const client = usePdsClient()
  return useQuery({
    queryKey: createQueryKey(marquePricingQueryKeyRoot, {}),
    queryFn: () => listPricing(client),
    staleTime: STALE.MINUTES.THIRTY,
  })
}

/**
 * Live availability and pricing for a typed name across the offered TLDs, one
 * page of TLDs per request. Results are indicative until checkout succeeds.
 */
export function useMarqueDomainSearchQuery({
  search,
  tlds,
}: {
  search: string
  tlds: TldPricing[]
}) {
  const client = usePdsClient()
  const {name, tld} = parseSearch(search)
  const ranked = rankTlds(tlds, tld)

  return useInfiniteQuery({
    queryKey: createQueryKey(marqueDomainSearchQueryKeyRoot, {name, ranked}),
    queryFn: ({pageParam}) =>
      checkAvailability(
        client,
        pageOfTlds(ranked, pageParam).map(suffix => `${name}${suffix}`),
      ),
    enabled: name.length > 0 && ranked.length > 0,
    initialPageParam: 1,
    getNextPageParam: (_lastPage, pages) =>
      pageOfTlds(ranked, pages.length + 1).length > 0
        ? pages.length + 1
        : undefined,
    staleTime: STALE.SECONDS.THIRTY,
  })
}

/** Registry-specific registrant fields a domain needs before checkout. */
export function useMarqueRequirementsQuery({domain}: {domain: string}) {
  const client = usePdsClient()
  return useQuery({
    queryKey: createQueryKey(marqueRequirementsQueryKeyRoot, {domain}),
    queryFn: async () => {
      const {results} = await getRequirements(client, [domain])
      return results[0] ?? null
    },
    staleTime: STALE.MINUTES.FIVE,
  })
}

/**
 * Checkout must return to an absolute HTTPS URL. Web comes back to this
 * origin; native has no origin of its own, so it uses the app's web address,
 * which also opens the app where universal links are set up.
 */
function checkoutReturnUrl() {
  const origin =
    IS_WEB && typeof window !== 'undefined'
      ? window.location.origin
      : OAUTH_BASE_URL
  return `${origin}/settings/account`
}

/** Validate an order and create its hosted payment page. */
export function useCreateMarqueCheckoutMutation() {
  const client = usePdsClient()
  return useMutation({
    mutationFn: (input: {
      items: CheckoutItem[]
      registrant: Registrant
      paymentMethod: PaymentMethod
    }) => {
      const returnUrl = checkoutReturnUrl()
      return createCheckout(client, {
        ...input,
        successUrl: returnUrl,
        cancelUrl: returnUrl,
      })
    },
  })
}

/**
 * Follow an order until it is provisioned or has failed. The redirect back
 * from the payment page proves nothing on its own, so this is the only source
 * of truth for whether a domain was registered.
 */
export function useMarqueOrderQuery({orderId}: {orderId: string}) {
  const client = usePdsClient()
  return useQuery({
    queryKey: createQueryKey(marqueOrderQueryKeyRoot, {orderId}),
    queryFn: () => getOrder(client, orderId),
    refetchInterval: ({state}) => {
      if (state.data && isOrderSettled(state.data)) return false
      // Back off once the quick first checks have not settled it.
      return state.dataUpdateCount < 5 ? 2e3 : 5e3
    },
  })
}

/** The account's active Marque domains, usable as handles. */
export function useMarqueDomainsQuery() {
  const client = usePdsClient()
  const {currentAccount} = useSession()
  const did = currentAccount?.did
  return useQuery({
    queryKey: createQueryKey(marqueDomainsQueryKeyRoot, {did}),
    queryFn: async (): Promise<{
      domains: {domain: string}[]
      spaceAccess: SpaceAccess
    }> => {
      const {domains, spaceAccess} = await listMarqueDomains(client, did!)
      return {
        domains: domains
          .filter(domain => domain.status === 'active')
          .map(({domain}) => ({domain}))
          .sort((a, b) => a.domain.localeCompare(b.domain)),
        spaceAccess,
      }
    },
    enabled: !!did,
    staleTime: STALE.MINUTES.FIVE,
  })
}

/** The Marque domain behind the account's current handle, if there is one. */
export function useMarqueDomainForHandle(handle?: string) {
  const {data} = useMarqueDomainsQuery()
  return handle && data ? findDomainForHandle(data.domains, handle) : undefined
}

/**
 * Write a newly registered domain's records to the user's PDS, which is what
 * makes Marque start serving it. Safe to run again for the same order.
 */
export function usePublishMarqueDomainMutation() {
  const client = usePdsClient()
  const queryClient = useQueryClient()
  const {currentAccount} = useSession()

  return useMutation({
    mutationFn: async (item: OrderItem) => {
      if (!currentAccount) throw new Error('Not signed in')
      await publishRegisteredDomain(client, currentAccount.did, item)
    },
    onSuccess() {
      void queryClient.invalidateQueries({
        queryKey: [marqueDomainsQueryKeyRoot],
      })
    },
    onError(error) {
      logger.error('marque: publishing domain records failed', {
        safeMessage: error,
      })
    },
  })
}

/** Where setting a handle is up to. */
export type HandleSetupStage = 'dns' | 'propagation' | 'handle'

export class MarqueHandleError extends Error {
  constructor(
    readonly code: 'dns-conflict' | 'dns-pending' | 'not-owned',
    /** How the account's Marque space answered while the zone was read. */
    readonly spaceAccess: SpaceAccess,
  ) {
    super(`Marque handle setup failed: ${code}`)
    this.name = 'MarqueHandleError'
  }
}

/*
 * How long to wait for the handle's TXT entry to show up in DNS. Marque sees
 * a public record on the firehose within seconds, but only polls a private
 * space about once a minute, and resolvers add their own delay on top.
 */
const PROPAGATION_TIMEOUT = {repo: 90e3, space: 180e3}
const PROPAGATION_POLL_INTERVAL = 4e3

/**
 * Make a Marque domain, or a name under it, the account's handle: add the
 * `_atproto` TXT entry to its zone, wait for DNS to serve it, then ask the PDS
 * to switch. `stage` reports progress while the mutation is pending.
 *
 * Fails with a {@link MarqueHandleError} for problems with the zone, or with
 * the PDS's own error if it refuses the handle.
 */
export function useSetMarqueHandleMutation({
  onSuccess,
}: {
  onSuccess?: (handle: string) => void
} = {}) {
  const pdsClient = usePdsClient()
  const appviewClient = useAppviewClient()
  const queryClient = useQueryClient()
  const {currentAccount} = useSession()
  const {partialRefreshSession} = useSessionApi()
  const [stage, setStage] = useState<HandleSetupStage>('dns')

  // Stop polling DNS once nothing is left on screen to report to.
  const unmounted = useRef(false)
  useEffect(() => {
    unmounted.current = false
    return () => {
      unmounted.current = true
    }
  }, [])

  const mutation = useMutation({
    mutationFn: async (input: string) => {
      if (!currentAccount) throw new Error('Not signed in')
      const {did} = currentAccount
      // callers validate the handle before submitting
      const handle = input as HandleString

      setStage('dns')
      const txt = await ensureAtprotoTxtRecord(pdsClient, did, handle)
      if (txt.status === 'conflict' || txt.status === 'not-owned') {
        throw new MarqueHandleError(
          txt.status === 'conflict' ? 'dns-conflict' : 'not-owned',
          txt.spaceAccess,
        )
      }

      setStage('propagation')
      const deadline = Date.now() + PROPAGATION_TIMEOUT[txt.home]
      for (;;) {
        const resolved = await appviewClient
          .call(com.atproto.identity.resolveHandle, {handle})
          .then(res => res.did === did)
          // Not resolving yet is the expected answer until DNS catches up.
          .catch(() => false)
        if (resolved) break
        if (unmounted.current || Date.now() > deadline) {
          throw new MarqueHandleError('dns-pending', txt.spaceAccess)
        }
        await new Promise(resolve =>
          setTimeout(resolve, PROPAGATION_POLL_INTERVAL),
        )
      }

      setStage('handle')
      await pdsClient.call(com.atproto.identity.updateHandle, {handle})
      /*
       * OAuth tokens live outside the password-session store, so refresh the
       * account directly for the new handle to show under either session type.
       */
      await partialRefreshSession()
      return handle
    },
    onSuccess(handle) {
      if (currentAccount) {
        void queryClient.invalidateQueries({
          queryKey: profileQueryKey(currentAccount.did),
        })
      }
      onSuccess?.(handle)
    },
  })

  return {...mutation, stage}
}
