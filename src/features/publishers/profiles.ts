import {PROFILES_BATCH_SIZE} from '#/state/queries/profile'
import {type PublisherRegistry} from './registry'

/**
 * The registry's accounts in fixed batches of one `getProfiles` call each.
 * Following reads all of them and the directory the ones it shows; cutting
 * them the same way lets the two share a cache.
 */
export function publisherProfileBatches(registry: PublisherRegistry) {
  const batches: string[][] = []
  for (let i = 0; i < registry.publishers.length; i += PROFILES_BATCH_SIZE)
    batches.push(
      registry.publishers
        .slice(i, i + PROFILES_BATCH_SIZE)
        .map(publisher => publisher.did),
    )
  return batches
}
