/*
 * Where events come from. The index is a contrail instance: a public,
 * unauthenticated XRPC service with open CORS that indexes calendar events and
 * RSVPs from the firehose. The app calls it directly.
 *
 * mu defaults to atmo.rsvp's instance, which the post embed already used. Oso
 * points the same code at its own instance by setting both variables. Neither
 * is run by Eurosky; see docs/events-plan.md.
 */

/** Base URL of the events index. */
export const EVENTS_INDEX_URL =
  process.env.EXPO_PUBLIC_EVENTS_INDEX_URL || 'https://atmo.rsvp'

/** XRPC namespace of the index's methods, e.g. `rsvp.atmo.event.getRecord`. */
export const EVENTS_INDEX_NAMESPACE =
  process.env.EXPO_PUBLIC_EVENTS_INDEX_NAMESPACE || 'rsvp.atmo'

/** Lexicon NSIDs of the records. */
export const EVENT_NSID = 'community.lexicon.calendar.event'
export const RSVP_NSID = 'community.lexicon.calendar.rsvp'

/** Page size for event lists. */
export const EVENTS_PAGE_SIZE = 30

/** Most attendee avatars shown with an event. */
export const EVENT_ATTENDEES_SHOWN = 5

/**
 * Page size for an event's RSVPs. Each page's profiles are fetched in one
 * getProfiles call, which takes at most 25 actors.
 */
export const EVENT_RSVPS_PAGE_SIZE = 25

/**
 * How many RSVPs an event needs to be listed on the discover page when the
 * viewer isn't searching. The index holds every event on the network, much of
 * it imported from other calendars by bots, often several times over; one
 * RSVP is a low bar that clears most of that.
 */
export const EVENTS_DISCOVER_MIN_RSVPS = 1
