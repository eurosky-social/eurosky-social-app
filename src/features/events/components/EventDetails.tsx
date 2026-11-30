import {View} from 'react-native'
import {Image} from 'expo-image'
import {Trans, useLingui} from '@lingui/react/macro'

import {makeProfileLink} from '#/lib/routes/links'
import {sanitizeDisplayName} from '#/lib/strings/display-names'
import {sanitizeHandle} from '#/lib/strings/handles'
import {toNiceDomain} from '#/lib/strings/url-helpers'
import {UserAvatar} from '#/view/com/util/UserAvatar'
import {atoms as a, useTheme} from '#/alf'
import {Earth_Stroke2_Corner0_Rounded as GlobeIcon} from '#/components/icons/Earth'
import {InlineLinkText} from '#/components/Link'
import {PostAlerts} from '#/components/moderation/PostAlerts'
import {ProfileHoverCard} from '#/components/ProfileHoverCard'
import {RichText} from '#/components/RichText'
import {Text} from '#/components/Typography'
import {getEventImageUrl} from '../links'
import {getEventScreenModeration} from '../moderation'
import {getEventPhase} from '../time'
import {EventAttendees} from './EventAttendees'
import {type LoadedEvent} from './EventGate'
import * as EventMeta from './EventMeta'
import {EventRsvpButtons} from './EventRsvpButtons'

/**
 * A wide image heads the page as a banner. A square or tall one, usually a
 * poster, would push the title and time off the screen up there, so it goes
 * below them at a limited width.
 */
const BANNER_MIN_ASPECT_RATIO = 1.5
const BANNER_MAX_ASPECT_RATIO = 3
const POSTER_MIN_ASPECT_RATIO = 0.75
const POSTER_MAX_WIDTH = 360

/** Everything about one event, as the body of its page. */
export function EventDetails({
  event,
  parsed,
  host,
  moderation,
}: Omit<LoadedEvent, 'refetch'>) {
  const t = useTheme()
  const {t: l} = useLingui()
  const phase = getEventPhase(parsed, new Date())
  /*
   * An RSVP points at one version of the event, so it needs the record's CID.
   * No point asking once the event is over or off.
   */
  const canRsvp =
    !!event.cid && parsed.status !== 'cancelled' && phase !== 'past'
  const {alerts} = getEventScreenModeration(moderation)
  // The event's image is the host's, so it follows their banner's moderation.
  const image = moderation.ui('banner').blur ? undefined : parsed.image
  const imageUrl = image && getEventImageUrl(event.did, image.cid)
  const imageAspectRatio = image?.aspectRatio ?? (image?.isBanner ? 16 / 9 : 1)
  const isBanner = imageAspectRatio >= BANNER_MIN_ASPECT_RATIO
  const hostName =
    sanitizeDisplayName(
      host.displayName || sanitizeHandle(host.handle, '@'),
      moderation.ui('displayName'),
    ) || sanitizeHandle(host.handle, '@')

  return (
    <View style={[a.gap_lg, a.px_xl, a.py_lg]}>
      {image && imageUrl && isBanner && (
        <Image
          source={{uri: imageUrl}}
          alt={image.alt}
          accessibilityIgnoresInvertColors
          contentFit="cover"
          style={[
            a.w_full,
            a.rounded_md,
            t.atoms.bg_contrast_25,
            {aspectRatio: Math.min(BANNER_MAX_ASPECT_RATIO, imageAspectRatio)},
          ]}
        />
      )}

      <View style={[a.gap_xs]}>
        <PostAlerts modui={alerts} view="expanded" style={[a.pb_xs]} />
        <EventMeta.Status event={parsed} phase={phase} />
        <Text
          emoji
          selectable
          accessibilityRole="header"
          style={[a.text_2xl, a.font_bold, a.leading_snug]}>
          {parsed.name}
        </Text>
        <View style={[a.flex_row, a.align_center, a.gap_sm, a.pt_xs]}>
          <UserAvatar
            type="user"
            size={20}
            avatar={host.avatar}
            moderation={moderation.ui('avatar')}
          />
          <Text
            emoji
            numberOfLines={1}
            style={[a.flex_1, a.text_sm, t.atoms.text_contrast_medium]}>
            <Trans comment="Who organises an event, e.g. “Hosted by Alice”">
              Hosted by{' '}
              <ProfileHoverCard did={host.did} inline>
                <InlineLinkText
                  to={makeProfileLink(host)}
                  label={l`View ${hostName}’s profile`}
                  disableMismatchWarning
                  emoji
                  style={[a.text_sm, a.font_semi_bold, t.atoms.text]}>
                  {hostName}
                </InlineLinkText>
              </ProfileHoverCard>
            </Trans>
          </Text>
        </View>
      </View>

      <View style={[a.gap_md]}>
        <EventMeta.Time event={parsed} detailed />
        <EventMeta.Place event={parsed} detailed />
        {parsed.onlineUrl && (
          <EventMeta.Row icon={GlobeIcon}>
            <InlineLinkText
              to={parsed.onlineUrl}
              label={l`Join online at ${toNiceDomain(parsed.onlineUrl)}`}
              style={[a.text_md, a.leading_snug]}>
              <Trans comment="Link to where an online event takes place, e.g. “Join online · zoom.us”">
                Join online · {toNiceDomain(parsed.onlineUrl)}
              </Trans>
            </InlineLinkText>
          </EventMeta.Row>
        )}
      </View>

      {canRsvp && <EventRsvpButtons event={event} size="large" />}
      <EventAttendees event={event} hostHandle={host.handle} />

      {image && imageUrl && !isBanner && (
        <Image
          source={{uri: imageUrl}}
          alt={image.alt}
          accessibilityIgnoresInvertColors
          contentFit="cover"
          style={[
            a.w_full,
            a.rounded_md,
            t.atoms.bg_contrast_25,
            {
              maxWidth: POSTER_MAX_WIDTH,
              aspectRatio: Math.max(POSTER_MIN_ASPECT_RATIO, imageAspectRatio),
            },
          ]}
        />
      )}

      {parsed.description && (
        <RichText
          value={parsed.description}
          enableTags
          selectable
          style={[a.text_md, a.leading_snug]}
        />
      )}

      {parsed.links.length > 0 && (
        <View style={[a.gap_sm, a.align_start]}>
          {parsed.links.map(link => (
            <InlineLinkText
              key={link.uri}
              to={link.uri}
              label={link.name || toNiceDomain(link.uri)}
              style={[a.text_md, a.leading_snug]}>
              {link.name || toNiceDomain(link.uri)}
            </InlineLinkText>
          ))}
        </View>
      )}
    </View>
  )
}
