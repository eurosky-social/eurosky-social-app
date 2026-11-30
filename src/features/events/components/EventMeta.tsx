import {View} from 'react-native'
import {Trans, useLingui} from '@lingui/react/macro'

import {atoms as a, useTheme} from '#/alf'
import {CalendarDays_Stroke2_Corner0_Rounded as CalendarIcon} from '#/components/icons/Calendar'
import {type Props as IconProps} from '#/components/icons/common'
import {Earth_Stroke2_Corner0_Rounded as GlobeIcon} from '#/components/icons/Earth'
import {PinLocation_Stroke2_Corner0_Rounded as PinIcon} from '#/components/icons/Pin'
import {Text} from '#/components/Typography'
import {getPlaceLabel, type ParsedEvent} from '../record'
import {type EventPhase, formatEventTime} from '../time'

/*
 * The pieces of an event that its page, its post embed and the discover list
 * all show. Use as `import * as EventMeta from './EventMeta'`.
 */

/**
 * What a reader must know before the time: that the event is off, over or on
 * right now. Renders nothing for an ordinary upcoming event.
 */
export function Status({
  event,
  phase,
}: {
  event: Pick<ParsedEvent, 'status'>
  phase?: EventPhase
}) {
  const t = useTheme()
  const style = [a.text_sm, a.font_semi_bold]

  if (event.status === 'cancelled') {
    return (
      <Text style={[style, {color: t.palette.negative_500}]}>
        <Trans comment="Label on an event that was cancelled">Cancelled</Trans>
      </Text>
    )
  }
  if (event.status === 'postponed') {
    return (
      <Text style={[style, {color: t.palette.negative_500}]}>
        <Trans comment="Label on an event that was postponed, with no new date yet">
          Postponed
        </Trans>
      </Text>
    )
  }
  if (phase === 'ongoing') {
    return (
      <Text style={[style, {color: t.palette.primary_500}]}>
        <Trans comment="Label on an event that is taking place right now">
          Happening now
        </Trans>
      </Text>
    )
  }
  if (phase === 'past') {
    return (
      <Text style={[style, t.atoms.text_contrast_medium]}>
        <Trans comment="Label on an event that is over">Ended</Trans>
      </Text>
    )
  }
  return null
}

/** A line of detail behind an icon, e.g. the time or the place. */
export function Row({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<IconProps>
  children: React.ReactNode
}) {
  const t = useTheme()
  return (
    <View style={[a.flex_row, a.gap_sm]}>
      <View style={[{paddingTop: 2}]}>
        <Icon size="sm" style={t.atoms.text_contrast_medium} />
      </View>
      <View style={[a.flex_1, a.gap_2xs]}>{children}</View>
    </View>
  )
}

/**
 * When the event is, in the viewer's timezone. An event somewhere else also
 * gets the time on the clocks there when `detailed`, and otherwise just a
 * note that the time shown is the viewer's.
 */
export function Time({
  event,
  detailed = false,
}: {
  event: ParsedEvent
  detailed?: boolean
}) {
  const t = useTheme()
  const {t: l, i18n} = useLingui()
  const time = formatEventTime(i18n, event)
  if (!time) return null

  return (
    <Row icon={CalendarIcon}>
      <Text
        numberOfLines={detailed ? undefined : 1}
        style={[
          detailed ? a.text_md : a.text_sm,
          a.leading_snug,
          !detailed && t.atoms.text_contrast_medium,
        ]}>
        {time.local
          ? l({
              message: `${time.viewer} · your time`,
              comment:
                'When an event starts, converted to the reader’s own timezone, e.g. “Fri, Dec 4, 12:00 PM · your time”',
            })
          : time.viewer}
      </Text>
      {detailed && time.local && (
        <Text style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {time.local}
        </Text>
      )}
    </Row>
  )
}

/**
 * Where the event is: the venue and, when `detailed`, its address. Online
 * events without a venue say so.
 */
export function Place({
  event,
  detailed = false,
}: {
  event: ParsedEvent
  detailed?: boolean
}) {
  const t = useTheme()
  const place = getPlaceLabel(event)
  const isOnline = event.mode === 'virtual' || event.mode === 'hybrid'

  if (!place) {
    // The page shows where to join instead; see EventDetails.
    if (!isOnline || (detailed && event.onlineUrl)) return null
    return (
      <Row icon={GlobeIcon}>
        <Text
          style={[
            detailed ? a.text_md : a.text_sm,
            a.leading_snug,
            !detailed && t.atoms.text_contrast_medium,
          ]}>
          <Trans comment="Where an event takes place, when it is online only">
            Online
          </Trans>
        </Text>
      </Row>
    )
  }

  return (
    <Row icon={PinIcon}>
      <Text
        emoji
        selectable={detailed}
        numberOfLines={detailed ? undefined : 1}
        style={[
          detailed ? a.text_md : a.text_sm,
          a.leading_snug,
          !detailed && t.atoms.text_contrast_medium,
        ]}>
        {place}
      </Text>
      {detailed && event.address && event.address !== place && (
        <Text
          emoji
          selectable
          style={[a.text_sm, a.leading_snug, t.atoms.text_contrast_medium]}>
          {event.address}
        </Text>
      )}
    </Row>
  )
}
