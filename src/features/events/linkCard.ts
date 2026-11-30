import {type Client, lexToJson} from '@atproto/lex'
import {type AtIdentifierString} from '@atproto/syntax'

import {app} from '#/lexicons'
import {getEvent} from './api'
import {EVENT_ATTENDEES_SHOWN} from './config'
import {getEventRecordFromPds, resolveHostPds} from './hostPds'
import {type EventRef, getEventImageUrl, makeEventUri} from './links'
import {getPlaceLabel, parseEvent} from './record'
import {combineEventSources} from './source'

/** Longest description put on a link card. */
const MAX_CARD_DESCRIPTION = 300

/** Self-labels that say nothing about what the host's images show. */
const HARMLESS_LABELS = ['!no-unauthenticated']

export type EventLinkCard = {
  title: string
  description: string
  /** The event's image, when it can go on a card anyone may see. */
  image?: string
}

/**
 * What a link card for one of our own event pages says, for the composer.
 * Our pages don't serve link previews yet, so this reads the event itself.
 * The image is left out when the host's account has labels: a card carries
 * none of its own. Undefined when the event or its host can't be loaded.
 */
export async function getEventLinkCard(
  appviewClient: Client,
  ref: EventRef,
): Promise<EventLinkCard | undefined> {
  const host = await appviewClient.call(app.bsky.actor.getProfile, {
    actor: ref.actor as AtIdentifierString,
  })
  const did = host.did
  const uri = makeEventUri(did, ref.rkey)
  const [indexed, stored] = await Promise.allSettled([
    getEvent({uri, hydrateRsvps: EVENT_ATTENDEES_SHOWN}),
    resolveHostPds(did).then(pds => getEventRecordFromPds(pds, did, ref.rkey)),
  ])
  let event
  try {
    event = combineEventSources(
      {uri, did, rkey: ref.rkey},
      indexed,
      stored.status === 'fulfilled'
        ? {status: 'fulfilled', value: {value: lexToJson(stored.value.value)}}
        : stored,
    )
  } catch {
    return undefined
  }
  const parsed = parseEvent(event.value)
  if (!parsed) return undefined

  const isLabelled = (host.labels ?? []).some(
    label => !HARMLESS_LABELS.includes(label.val),
  )
  const description = parsed.description ?? getPlaceLabel(parsed) ?? ''
  return {
    title: parsed.name,
    description:
      description.length > MAX_CARD_DESCRIPTION
        ? `${description.slice(0, MAX_CARD_DESCRIPTION - 1).trimEnd()}…`
        : description,
    image:
      parsed.image && !isLabelled
        ? getEventImageUrl(did, parsed.image.cid, 'feed_fullsize')
        : undefined,
  }
}
