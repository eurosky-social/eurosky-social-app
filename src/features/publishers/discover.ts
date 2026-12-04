import {PUBLISHERS} from './publishers'
import {getPublisherRegistry} from './registry'

/**
 * The publishers Discover and Shorts read: the bundled featured set, as the
 * registry knows it. The one place that chooses, so it can become the outlets
 * in the reader's languages, or a list the server ranks, without the feed
 * knowing.
 */
export function discoverPublisherDids(registry = getPublisherRegistry()) {
  return PUBLISHERS.flatMap(
    publisher => registry.findByDid(publisher.did)?.did ?? [],
  )
}
