import {type ModerationDecision} from '@bsky/sdk/moderation'

/**
 * Whether the embed should fall back to the ordinary link card: the link
 * isn't an event, the event or its host can't be loaded, or the host is
 * hidden from the viewer. The embed has no retry, so any error falls back,
 * not only the AppView's 400 for accounts it doesn't serve.
 */
export function isEventEmbedUnavailable({
  hasRef,
  resolveError,
  eventError,
  hasUnreadableRecord,
  hostError,
  moderation,
}: {
  hasRef: boolean
  resolveError?: unknown
  eventError?: unknown
  /** The event loaded, but its record can't be read. */
  hasUnreadableRecord: boolean
  hostError?: unknown
  moderation?: ModerationDecision
}): boolean {
  const modui = moderation?.ui('contentList')
  return (
    !hasRef ||
    !!resolveError ||
    !!eventError ||
    hasUnreadableRecord ||
    !!hostError ||
    !!modui?.filter ||
    !!modui?.blur
  )
}
