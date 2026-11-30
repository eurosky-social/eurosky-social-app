import {moderateProfile} from '@bsky/sdk/moderation'
import {plural} from '@lingui/core/macro'
import {useLingui} from '@lingui/react/macro'

import {useApplyProfileShadow} from '#/state/cache/profile-shadow'
import {useModerationOpts} from '#/state/preferences/moderation-opts'
import {useProfilesQuery} from '#/state/queries/profile'
import {atoms as a, useTheme} from '#/alf'
import {AvatarStack} from '#/components/AvatarStack'
import {Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {EVENT_ATTENDEES_SHOWN} from '../config'
import {makeEventLink} from '../links'
import {GET_PROFILES_MAX, toProfileDids} from '../queries'
import {getHydratedAttendees} from '../rsvp'
import {type EventRecord} from '../types'

/**
 * A few faces of people going or interested, beside how many are, linking to
 * the full lists. Accounts the viewer blocks, mutes or is blocked by are left
 * out of the faces. Renders nothing when nobody has RSVP'd.
 */
export function EventAttendees({
  event,
  hostHandle,
  size = 24,
}: {
  event: EventRecord
  hostHandle?: string
  size?: number
}) {
  const t = useTheme()
  const {t: l} = useLingui()
  const moderationOpts = useModerationOpts()
  const applyProfileShadow = useApplyProfileShadow()
  // One getProfiles call, which fails outright on an invalid DID.
  const dids = toProfileDids(getHydratedAttendees(event)).slice(
    0,
    GET_PROFILES_MAX,
  )
  const {data} = useProfilesQuery({handles: dids})

  const goingCount = event.rsvpsGoingCount ?? 0
  const interestedCount = event.rsvpsInterestedCount ?? 0
  if (goingCount === 0 && interestedCount === 0) return null

  const profiles = moderationOpts
    ? (data?.profiles ?? [])
        .map(applyProfileShadow)
        .filter(
          profile =>
            !moderateProfile(profile, moderationOpts).ui('profileList').filter,
        )
        // getProfiles doesn't promise an order.
        .sort((x, y) => dids.indexOf(x.did) - dids.indexOf(y.did))
        .slice(0, EVENT_ATTENDEES_SHOWN)
    : []

  const summary = [
    goingCount > 0
      ? plural(goingCount, {one: '# going', other: '# going'})
      : undefined,
    interestedCount > 0
      ? plural(interestedCount, {one: '# interested', other: '# interested'})
      : undefined,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Link
      to={`${makeEventLink(event, hostHandle)}/rsvps`}
      label={l({
        message: `${summary}. See who’s going`,
        comment:
          'Screen reader label for the RSVP counts of an event, e.g. “3 going · 2 interested. See who’s going”',
      })}
      style={[a.self_start, a.flex_row, a.align_center, a.gap_sm]}>
      {profiles.length > 0 && <AvatarStack profiles={profiles} size={size} />}
      <Text style={[a.text_sm, t.atoms.text_contrast_medium]}>{summary}</Text>
    </Link>
  )
}
