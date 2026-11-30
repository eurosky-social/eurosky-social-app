import {type ModerationDecision, ModerationUI} from '@bsky/sdk/moderation'

/*
 * An event is its host's content, so it is moderated by the host's account,
 * like a post by its author.
 */

/**
 * What the event screen does about the host's labels: `gate` hides the event
 * behind a warning, `alerts` are shown with it.
 *
 * Labels that blur content but aren't adult-only (spam, impersonation, a
 * labeler's own) only alert in `contentView`, whatever the viewer set them to.
 * The viewer's “hide” still has to keep the event out of sight, so a label
 * that filters lists gates the screen too.
 */
export function getEventScreenModeration(moderation: ModerationDecision) {
  const view = moderation.ui('contentView')
  const list = moderation.ui('contentList')

  const gate = new ModerationUI()
  gate.noOverride = view.noOverride
  gate.blurs.push(...view.blurs)
  for (const cause of list.filters) {
    if (cause.type === 'label' && !gate.blurs.includes(cause)) {
      gate.blurs.push(cause)
      if (cause.noOverride) gate.noOverride = true
    }
  }

  const alerts = new ModerationUI()
  const gated = new Set(gate.blurs)
  alerts.alerts.push(...view.alerts.filter(cause => !gated.has(cause)))
  alerts.informs.push(...view.informs.filter(cause => !gated.has(cause)))
  return {gate, alerts}
}

/**
 * The image to show on an event's post embed. The host's image follows their
 * banner's moderation. Links from other events apps keep the link card's own
 * image, made for the event, but that is the host's too: it waits for the
 * host's moderation like the rest, and goes when the banner is blurred.
 */
export function getEventEmbedThumb({
  isBrandLink,
  linkThumb,
  recordThumb,
  moderation,
}: {
  isBrandLink?: boolean
  /** The link card's image. */
  linkThumb?: string
  /** The event record's image, through the image CDN. */
  recordThumb?: string
  /** The host's moderation; undefined until it has loaded. */
  moderation?: ModerationDecision
}): string | undefined {
  if (!moderation || moderation.ui('banner').blur) return undefined
  return isBrandLink ? recordThumb : (linkThumb ?? recordThumb)
}
