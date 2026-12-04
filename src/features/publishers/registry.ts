import {createContext, useContext, useSyncExternalStore} from 'react'

import {PRODUCT} from '#/config/product'
import {IS_DUTCH_API_CONFIGURED} from '#/features/news/dutch/config'
import {PUBLISHERS} from './publishers'

export type Publisher = {
  /** The news API's outlet slug, and the `:publisher` of `/publisher/:publisher`. */
  id: string
  name: string
  /** Shown as the handle until the profile loads. */
  domain: string
  did: string
  /** ISO 639-1, where the registry knows it. */
  language?: string
}

export type PublisherRegistry = {
  publishers: readonly Publisher[]
  /**
   * The first answer is still on its way, so an unknown publisher may yet turn
   * up. False once the registry is settled, on the API's list or the bundled one.
   */
  pending: boolean
  find(id?: string): Publisher | undefined
  findByDid(did?: string): Publisher | undefined
  /** In registry order, which keeps feed rotations and cache keys stable. */
  sort(dids: readonly string[]): string[]
}

/**
 * A registry of `loaded` publishers, or of the bundled list without them. The
 * bundled accounts the API does not list stay publishers, at the end, so
 * Discover's featured set never depends on what the API knows.
 */
export function createPublisherRegistry(
  loaded?: readonly Publisher[],
  pending = false,
): PublisherRegistry {
  /* By DID and by ID: either one twice would break lookups and list keys. */
  const dids = new Set(loaded?.map(publisher => publisher.did))
  const ids = new Set(loaded?.map(publisher => publisher.id))
  const publishers: readonly Publisher[] = loaded
    ? [
        ...loaded,
        ...PUBLISHERS.filter(
          publisher => !dids.has(publisher.did) && !ids.has(publisher.id),
        ),
      ]
    : PUBLISHERS
  const byId = new Map(publishers.map(publisher => [publisher.id, publisher]))
  const byDid = new Map(publishers.map(publisher => [publisher.did, publisher]))
  const order = new Map(
    publishers.map((publisher, index) => [publisher.did, index]),
  )
  return {
    publishers,
    pending,
    find: id => (id ? byId.get(id) : undefined),
    findByDid: did => (did ? byDid.get(did) : undefined),
    sort: selected =>
      [...new Set(selected)]
        .filter(did => order.has(did))
        .sort((x, y) => order.get(x)! - order.get(y)!),
  }
}

/** Whether this build reads the registry from the news API at all. */
export const CAN_READ_PUBLISHERS =
  PRODUCT.id === 'news' && IS_DUTCH_API_CONFIGURED

/*
 * What code outside React reads, mirrored from `PublisherRegistryProvider`.
 * Pending from the start where the API can be asked, as the provider's first
 * render is.
 */
let registry = createPublisherRegistry(undefined, CAN_READ_PUBLISHERS)
const listeners = new Set<() => void>()

/** The current registry, for code outside React. Components use `usePublisherRegistry`. */
export function getPublisherRegistry() {
  return registry
}

export function setPublisherRegistry(next: PublisherRegistry) {
  registry = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * The registry of the account whose tree this is, from
 * `PublisherRegistryProvider`. It is derived while rendering, so a tree
 * mounted for another account never sees the previous account's list.
 */
export const PublisherRegistryContext = createContext<
  PublisherRegistry | undefined
>(undefined)

function subscribeToNothing() {
  return () => {}
}

/**
 * The current registry; re-renders when the API's list arrives or goes.
 * Without a provider (the social product, tests) it is the module's registry.
 */
export function usePublisherRegistry() {
  const provided = useContext(PublisherRegistryContext)
  const stored = useSyncExternalStore(
    provided ? subscribeToNothing : subscribe,
    getPublisherRegistry,
    getPublisherRegistry,
  )
  return provided ?? stored
}

export function findPublisherByDid(did?: string) {
  return registry.findByDid(did)
}

export function findPublisher(id?: string) {
  return registry.find(id)
}
