import {
  moderateProfile,
  type ModerationDecision,
  type ModerationOpts,
} from '@bsky/sdk/moderation'

import {type app} from '#/lexicons'
import {parseEventUri} from './links'
import {type ParsedEvent, parseEvent} from './record'
import {type EventPhase, getEventPhase} from './time'
import {type EventRecord, type ListResponse} from './types'

type ProfileView = app.bsky.actor.defs.ProfileViewDetailed

/** A page of events from the index, with their hosts' AppView profiles. */
export type EventsDiscoverPage = ListResponse<EventRecord> & {
  hosts: ProfileView[]
}

export type EventsDiscoverItem = {
  event: EventRecord
  parsed: ParsedEvent
  host: ProfileView
  moderation: ModerationDecision
  phase?: EventPhase
}

/**
 * The events to list from the pages fetched so far. The index lists every
 * event on the network, so this is where the viewer's moderation applies: an
 * event is dropped when its host is blocked, muted, or hidden or warned
 * about by a label for this viewer, or isn't served by the AppView at all (deactivated or taken
 * down). Events that are cancelled or already over, unreadable or malformed
 * records and repeats are dropped too.
 */
export function getEventsDiscoverItems(
  pages: EventsDiscoverPage[],
  moderationOpts: ModerationOpts,
  now: Date,
): EventsDiscoverItem[] {
  const hosts = new Map<string, ProfileView>(
    pages.flatMap(page => page.hosts).map(host => [host.did, host]),
  )
  const seen = new Set<string>()
  const items: EventsDiscoverItem[] = []
  for (const event of pages.flatMap(page => page.records)) {
    if (seen.has(event.uri)) continue
    seen.add(event.uri)
    // The index's records end up in links and AT-URIs; skip malformed ones.
    const ref = parseEventUri(event.uri)
    if (!ref || ref.did !== event.did || ref.rkey !== event.rkey) continue
    const host = hosts.get(event.did)
    const parsed = parseEvent(event.value)
    if (!host || !parsed || parsed.status === 'cancelled') continue
    // The index filters by day, so today's list starts with what's over.
    const phase = getEventPhase(parsed, now)
    if (phase === 'past') continue
    const moderation = moderateProfile(host, moderationOpts)
    // Nothing in the list sits behind a warning, so warned hosts go too.
    const modui = moderation.ui('contentList')
    if (modui.filter || modui.blur) continue
    items.push({event, parsed, host, moderation, phase})
  }
  return items
}
