import {useSyncExternalStore} from 'react'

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
  const dids = new Set(loaded?.map(publisher => publisher.did))
  const publishers: readonly Publisher[] = loaded
    ? [...loaded, ...PUBLISHERS.filter(publisher => !dids.has(publisher.did))]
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
 * Pending from the start where the API can be asked, so a direct link to one
 * of its outlets waits for `PublisherRegistrySync` instead of flashing "not
 * found" on the bundled list.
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

/** The current registry; re-renders when the API's list arrives or goes. */
export function usePublisherRegistry() {
  return useSyncExternalStore(
    subscribe,
    getPublisherRegistry,
    getPublisherRegistry,
  )
}

export function findPublisherByDid(did?: string) {
  return registry.findByDid(did)
}

export function findPublisher(id?: string) {
  return registry.find(id)
}
