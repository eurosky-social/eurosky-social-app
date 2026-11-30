import {View} from 'react-native'
import {Image} from 'expo-image'
import {moderateProfile} from '@bsky/sdk/moderation'
import {useLingui} from '@lingui/react/macro'

import {useHaptics} from '#/lib/haptics'
import {getErrorStatus} from '#/lib/xrpc-error'
import {useMaybeProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfileQuery} from '#/state/queries/profile'
import {atoms as a, useTheme} from '#/alf'
import {Divider} from '#/components/Divider'
import {Link} from '#/components/Link'
import {Loader} from '#/components/Loader'
import {ExternalEmbed} from '#/components/Post/Embed/ExternalEmbed'
import {Text} from '#/components/Typography'
import {type CustomEmbedComponentProps} from '#/features/customEmbeds/types'
import {EventAttendees} from '#/features/events/components/EventAttendees'
import * as EventMeta from '#/features/events/components/EventMeta'
import {EventRsvpButtons} from '#/features/events/components/EventRsvpButtons'
import {
  getEventImageUrl,
  makeEventLink,
  parseEventUrl,
} from '#/features/events/links'
import {useEventByRefQuery} from '#/features/events/queries'
import {parseEvent} from '#/features/events/record'
import {getEventPhase} from '#/features/events/time'

/**
 * A link to a calendar event, shown as the event with RSVP buttons. Pressing
 * it opens the event's page in the app. Falls back to the ordinary link card
 * when the event can't be loaded or its host is hidden from the viewer.
 */
export function AtmoRsvpEmbed({
  view,
  onOpen,
  style,
}: CustomEmbedComponentProps) {
  const t = useTheme()
  const {t: l} = useLingui()
  const haptics = useHaptics()
  const moderationOpts = useModerationOpts()

  const ref = parseEventUrl(view.uri)
  const {
    data: event,
    error: eventError,
    resolveError,
    did,
  } = useEventByRefQuery(ref)
  const {data: hostUnshadowed, error: hostError} = useProfileQuery({did})
  // Shadowed, so blocking or muting the host elsewhere applies here at once.
  const host = useMaybeProfileShadow(hostUnshadowed)
  const parsed = event ? parseEvent(event.value) : undefined
  const moderation =
    host && moderationOpts ? moderateProfile(host, moderationOpts) : undefined
  const modui = moderation?.ui('contentList')

  const isUnavailable =
    !ref ||
    !!resolveError ||
    !!eventError ||
    (!!event && !parsed) ||
    // The AppView answers 400 for accounts it doesn't serve.
    getErrorStatus(hostError) === 400 ||
    !!modui?.filter ||
    !!modui?.blur
  if (isUnavailable) {
    return <ExternalEmbed link={view} onOpen={onOpen} style={style} />
  }

  /*
   * Nothing from the record shows until the host's moderation is known. The
   * link card's own title and thumbnail are what any link would show.
   */
  const loaded =
    event && parsed && host && moderation
      ? {event, parsed, host, moderation}
      : undefined
  const title = loaded?.parsed.name || view.title || view.uri
  const description = loaded ? loaded.parsed.description : view.description
  const phase = loaded ? getEventPhase(loaded.parsed, new Date()) : undefined
  const canRsvp =
    !!loaded?.event.cid &&
    loaded.parsed.status !== 'cancelled' &&
    phase !== 'past'
  const hasAttendees =
    !!loaded &&
    (loaded.event.rsvpsGoingCount ?? 0) +
      (loaded.event.rsvpsInterestedCount ?? 0) >
      0

  const image =
    loaded && !loaded.moderation.ui('banner').blur
      ? loaded.parsed.image
      : undefined
  const recordThumb =
    loaded && image
      ? getEventImageUrl(loaded.event.did, image.cid, 'feed_thumbnail')
      : undefined
  /*
   * Other events apps unfurl to an image made for the event, so their links
   * keep the link card's thumbnail. Our own pages don't, so take the image
   * from the record instead.
   */
  const thumb = ref.isBrandLink ? recordThumb : (view.thumb ?? recordThumb)

  return (
    <View
      style={[
        a.flex_col,
        a.rounded_md,
        a.overflow_hidden,
        a.w_full,
        a.border,
        t.atoms.border_contrast_low,
        style,
      ]}>
      <Link
        label={l`View event “${title}”`}
        to={
          loaded
            ? makeEventLink(loaded.event, loaded.host.handle)
            : makeEventLink({did: ref.actor, rkey: ref.rkey})
        }
        onPress={() => {
          haptics.tap()
          onOpen?.()
        }}>
        <View style={[a.w_full]}>
          {thumb ? (
            <Image
              style={[a.aspect_card]}
              source={{uri: thumb}}
              accessibilityIgnoresInvertColors
              loading="lazy"
            />
          ) : undefined}

          <View style={[a.px_md, a.py_sm, a.gap_xs]}>
            {loaded && <EventMeta.Status event={loaded.parsed} phase={phase} />}
            <Text
              emoji
              numberOfLines={2}
              style={[a.text_md, a.font_bold, a.leading_snug]}>
              {title}
            </Text>

            {loaded && (
              <View style={[a.gap_2xs, a.pt_2xs]}>
                <EventMeta.Time event={loaded.parsed} />
                <EventMeta.Place event={loaded.parsed} />
              </View>
            )}

            {description ? (
              <Text
                emoji
                numberOfLines={2}
                style={[
                  a.text_sm,
                  a.leading_snug,
                  a.pt_2xs,
                  t.atoms.text_contrast_medium,
                ]}>
                {description}
              </Text>
            ) : undefined}
          </View>
        </View>
      </Link>

      {(!loaded || canRsvp || hasAttendees) && (
        <>
          <Divider />
          <View
            style={[
              a.flex_row,
              a.align_center,
              a.justify_between,
              a.flex_wrap,
              a.gap_sm,
              a.px_md,
              a.py_sm,
            ]}>
            <View style={[a.flex_row, a.align_center, a.flex_1]}>
              {loaded ? (
                <EventAttendees
                  event={loaded.event}
                  hostHandle={loaded.host.handle}
                />
              ) : (
                <Loader size="sm" />
              )}
            </View>
            {loaded && canRsvp && <EventRsvpButtons event={loaded.event} />}
          </View>
        </>
      )}
    </View>
  )
}
