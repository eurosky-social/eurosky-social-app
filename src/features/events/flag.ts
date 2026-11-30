import {Features, features} from '#/analytics/features'

/**
 * The events discover page ships switched off: no entry point, Not Found at
 * its route, and no list requests to the events index.
 */
export function isEventsDiscoverEnabled() {
  return features.enabled(Features.EventsDiscoverEnable)
}
